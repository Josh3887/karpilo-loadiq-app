import {Webhook} from 'svix';
import {MailError,exactRecipient,normalizeEmail,uuid} from './service.mjs';

async function boundedEmail(response) {
  if (!response.ok) throw new MailError(503, 'Mail provider unavailable');
  const reader = response.body?.getReader();
  if (!reader) throw new MailError(503, 'Invalid provider response');
  const chunks = []; let size = 0;
  try {
    for (;;) {
      const {done,value} = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > 2*1024*1024) { await reader.cancel(); throw new MailError(503, 'Provider response too large'); }
      chunks.push(value);
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { throw new MailError(503, 'Invalid provider response'); }
  } finally { reader.releaseLock(); }
}

// Dependencies are injected so the full authorization and retry boundary is testable.
export function createHandler({config,service,fetcher=fetch}) {
  return async event => {
    const response = (statusCode, body) => ({statusCode,headers:{'content-type':'application/json','cache-control':'private, no-store'},body:JSON.stringify(body)});
    try {
      const settings = await config();
      if (!settings.enabled) return response(503,{error:'Feedback mail intake is not enabled'});
      const path = event.rawPath, method = event.requestContext?.http?.method;
      if (path === '/v1/feedback-mail/resend' && method === 'POST') {
        if (!settings.webhookSecret || !settings.apiKey || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.recipient??'')) throw new MailError(503,'Intake configuration missing');
        const raw = event.isBase64Encoded ? Buffer.from(event.body??'','base64').toString('utf8') : event.body??'';
        if (Buffer.byteLength(raw)>128*1024) return response(413,{error:'Request too large'});
        const headers = Object.fromEntries(Object.entries(event.headers??{}).map(([key,value])=>[key.toLowerCase(),value]));
        let payload;
        try { payload = new Webhook(settings.webhookSecret).verify(raw,headers); }
        catch { return response(401,{error:'Invalid webhook signature'}); }
        if (payload.type !== 'email.received') return response(200,{ignored:true});
        if (!uuid(payload.data?.email_id)) throw new MailError(400,'Invalid email identifier');
        const recipient = settings.recipient.toLowerCase();
        if (!exactRecipient(payload.data?.to,recipient)) return response(200,{ignored:true});
        const upstream = await fetcher('https://api.resend.com/emails/receiving/'+payload.data.email_id, {
          headers:{authorization:'Bearer '+settings.apiKey}, redirect:'error',signal:AbortSignal.timeout(6000)
        });
        const email = await boundedEmail(upstream);
        if (!exactRecipient(email?.to,recipient)) throw new MailError(503,'Provider recipient mismatch');
        const normalized = normalizeEmail(email,payload.data.email_id,recipient);
        return response(200,await service.ingest(normalized));
      }
      if (path !== '/v1/feedback-mail' || !['GET','POST'].includes(method)) return response(404,{error:'Not found'});
      const actor = event.requestContext?.authorizer?.iam?.userArn;
      if (!actor || !settings.hqPrincipal || actor !== settings.hqPrincipal) return response(403,{error:'Founder gateway access required'});
      if (method === 'GET') {
        const query = event.queryStringParameters??{};
        return response(200,query.id !== undefined ? await service.get(query.id) : await service.list(query.offset));
      }
      const raw = event.isBase64Encoded ? Buffer.from(event.body??'','base64').toString('utf8') : event.body??'';
      if (Buffer.byteLength(raw)>4000) return response(413,{error:'Request too large'});
      return response(200,await service.review(JSON.parse(raw),actor));
    } catch (error) {
      const status = error instanceof MailError ? error.status : error instanceof SyntaxError ? 400 : 503;
      return response(status,{error:status===409?'Message changed; refresh before reviewing':status===400?'Invalid request':'Feedback mail unavailable'});
    }
  };
}
