import {randomUUID} from 'node:crypto';

export class MailError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const fail = () => { throw new MailError(400, 'Invalid request'); };
export function exactRecipient(to, recipient) {
  return Array.isArray(to) && to.some(value => typeof value === 'string' && value.trim().toLowerCase() === recipient);
}

export function normalizeEmail(email, expectedId, recipient) {
  if (!email || email.id !== expectedId || !uuid(email.id) || !exactRecipient(email.to, recipient)) fail();
  if (typeof email.from !== 'string' || !email.from.trim() || typeof email.created_at !== 'string' || !Number.isFinite(Date.parse(email.created_at))) fail();
  const htmlOnly = !email.text && !!email.html;
  const body = typeof email.text === 'string' ? email.text : htmlOnly ? '[HTML-only message. Inspect the original in the provider mailbox.]' : '';
  const subject = typeof email.subject === 'string' ? email.subject : '';
  // Strip NUL, which PostgreSQL text cannot store. Never interpret markup or commands.
  const clean = (value, limit) => value.replaceAll('\u0000', '').slice(0, limit);
  return {id: randomUUID(), providerId: email.id, sender: clean(email.from, 500), recipient,
    subject: clean(subject, 500), body: clean(body, 40000),
    truncated: body.length > 40000 || subject.length > 500 || email.from.length > 500,
    htmlOnly, attachmentCount: Array.isArray(email.attachments) ? email.attachments.length : 0,
    receivedAt: new Date(email.created_at).toISOString()};
}

export function validateIntake(email) {
  if (!email || !uuid(email.id) || !uuid(email.providerId) ||
      typeof email.sender!=='string' || !email.sender.trim() || email.sender.length>500 ||
      typeof email.recipient!=='string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.recipient) || email.recipient.length>320 ||
      typeof email.subject!=='string' || email.subject.length>500 ||
      typeof email.body!=='string' || email.body.length>40000 ||
      typeof email.truncated!=='boolean' || typeof email.htmlOnly!=='boolean' ||
      !Number.isSafeInteger(email.attachmentCount) || email.attachmentCount<0 ||
      typeof email.receivedAt!=='string' || !Number.isFinite(Date.parse(email.receivedAt))) fail();
  // Explicit projection drops any caller-supplied account/publication/review state.
  return Object.fromEntries(['id','providerId','sender','recipient','subject','body','truncated',
    'htmlOnly','attachmentCount','receivedAt'].map(key=>[key,email[key]]));
}

export function mailService(transaction) {
  return {
    ingest: email => transaction('ingest', async db => {
      // No RETURNING or SELECT grant: ingestion cannot read any existing email.
      await db.query(`INSERT INTO karpilo.feedback_mail
        (id,provider_id,sender,recipient,subject,body,truncated,html_only,attachment_count,received_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING`,
        [email.id,email.providerId,email.sender,email.recipient,email.subject,email.body,
          email.truncated,email.htmlOnly,email.attachmentCount,email.receivedAt]);
      return {accepted:true};
    }),
    list: async rawOffset => {
      const value = String(rawOffset ?? '0');
      if (!/^(0|[1-9][0-9]{0,5})$/.test(value) || Number(value) > 100000) fail();
      const offset = Number(value);
      return transaction('review', async db => {
        const {rows} = await db.query(`SELECT id,sender,subject,received_at,created_at,reviewed,version,
          attachment_count,truncated,html_only FROM karpilo.feedback_mail
          ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET $1`, [offset]);
        return {messages:rows.slice(0,50),nextOffset:rows.length>50?offset+50:null};
      });
    },
    get: async id => {
      if (!uuid(id)) fail();
      return transaction('review', async db => {
        const {rows} = await db.query(`SELECT id,provider_id,sender,recipient,subject,body,received_at,
          created_at,reviewed,version,attachment_count,truncated,html_only
          FROM karpilo.feedback_mail WHERE id=$1`, [id]);
        if (!rows[0]) throw new MailError(404, 'Message not found');
        return {message:rows[0]};
      });
    },
    review: async (input, actor) => {
      if (!input || !uuid(input.id) || typeof input.reviewed !== 'boolean' ||
          !Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1 ||
          typeof input.reason !== 'string' || !input.reason.trim() || input.reason.trim().length > 500 || !actor) fail();
      return transaction('review', async db => {
        const {rows} = await db.query(`UPDATE karpilo.feedback_mail SET reviewed=$2,version=version+1
          WHERE id=$1 AND version=$3 RETURNING id,reviewed,version`, [input.id,input.reviewed,input.expectedVersion]);
        if (!rows[0]) throw new MailError(409, 'Message changed; refresh before reviewing');
        await db.query(`INSERT INTO karpilo.feedback_mail_audit(mail_id,actor,reviewed,reason,version)
          VALUES($1,$2,$3,$4,$5)`, [input.id,actor,input.reviewed,input.reason.trim(),rows[0].version]);
        return rows[0];
      });
    }
  };
}
