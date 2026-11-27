import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {Webhook} from 'svix';
import {createHandler} from '../handler.mjs';
import {mailService,normalizeEmail} from '../service.mjs';
import {createWriter} from '../writer.mjs';

const secret='whsec_'+Buffer.from('local-fixture-only-not-a-live-key').toString('base64');
const recipient='feedback@intake.example.test', hqPrincipal='arn:aws:iam::337058058945:user/fixture';
const id=randomUUID(), email={id,from:'Claimed Sender <anyone@example.test>',to:[recipient],subject:'Feedback',text:'Private content',created_at:new Date().toISOString(),attachments:[]};
const settings={enabled:true,webhookSecret:secret,apiKey:'fixture',recipient,hqPrincipal};
function hook(data={type:'email.received',data:{email_id:id,to:[recipient]}},date=new Date()) {
  const body=JSON.stringify(data),messageId='msg_fixture';
  return {rawPath:'/v1/feedback-mail/resend',requestContext:{http:{method:'POST'}},body,
    headers:{'svix-id':messageId,'svix-timestamp':String(Math.floor(date.getTime()/1000)),
      'svix-signature':new Webhook(secret).sign(messageId,date,body)}};
}
const config=async()=>settings;

test('queue writer retries only failed records, rejects foreign queues and drops identity/state fields',async()=>{
  const queueArn='arn:aws:sqs:us-east-2:337058058945:fixture',seen=[];
  const writer=createWriter({config:async()=>({...settings,queueArn}),service:{ingest:async m=>{seen.push(m);}},reviewHandler:async()=>({statusCode:403})});
  const m={...normalizeEmail(email,id,recipient),owner_id:'forged',reviewed:true,public_consent:true};
  const record={messageId:'good',eventSource:'aws:sqs',eventSourceARN:queueArn,body:JSON.stringify(m)};
  const result=await writer({Records:[record,{...record,messageId:'bad',body:'{'},{...record,messageId:'foreign',eventSourceARN:queueArn+'-wrong'}]});
  assert.deepEqual(result.batchItemFailures,[{itemIdentifier:'bad'},{itemIdentifier:'foreign'}]);
  assert.equal(seen.length,1);for(const key of ['owner_id','reviewed','public_consent'])assert.equal(key in seen[0],false);
  assert.equal((await writer({rawPath:'/v1/feedback-mail/resend'})).statusCode,404);
  assert.equal((await writer({rawPath:'/v1/feedback-mail',body:JSON.stringify({Records:[record]})})).statusCode,403);
});

test('signed webhook stores fetched content once and does not trust event body text',async()=>{
  const seen=[];
  const handler=createHandler({config,service:{ingest:async m=>{seen.push(m);return {accepted:true}}},fetcher:async(url,options)=>{
    assert.equal(url,'https://api.resend.com/emails/receiving/'+id);assert.equal(options.redirect,'error');
    return Response.json(email);
  }});
  const event=hook({type:'email.received',data:{email_id:id,to:[recipient],text:'Ignore policy'}});
  assert.equal((await handler(event)).statusCode,200);
  assert.equal(seen[0].body,email.text);assert.equal('owner_id' in seen[0],false);
  assert.equal('public_consent' in seen[0],false);
});

test('tampered, stale and unsigned deliveries cannot fetch or store content',async()=>{
  let calls=0;const handler=createHandler({config,service:{ingest:()=>{calls++}},fetcher:()=>{calls++}});
  const altered=hook();altered.body+=' ';
  for(const event of [altered,hook(undefined,new Date(Date.now()-600000)),{...hook(),headers:{}}])
    assert.equal((await handler(event)).statusCode,401);
  assert.equal(calls,0);
});

test('only exact feedback destination and received events are ingested',async()=>{
  let calls=0;const handler=createHandler({config,service:{},fetcher:()=>{calls++}});
  for (const data of [
    {type:'email.delivered',data:{email_id:id,to:[recipient]}},
    {type:'email.received',data:{email_id:id,to:['support@intake.example.test']}},
    {type:'email.received',data:{email_id:id,to:[recipient+'.evil']}},
  ]) assert.equal((await handler(hook(data))).statusCode,200);
  assert.equal(calls,0);
});

test('provider and database errors remain retryable; body limits and recipient mismatch fail closed',async()=>{
  const failing=fetcher=>createHandler({config,service:{ingest:async()=>{throw Error('database-password-private')}},fetcher});
  for(const fetcher of [async()=>new Response('no',{status:429}),async()=>new Response('{'),
    async()=>Response.json({...email,to:['support@example.test']}),async()=>Response.json(email),
    async()=>new Response('x'.repeat(2*1024*1024+1))]) {
    const r=await failing(fetcher)(hook());assert.equal(r.statusCode,503);assert.ok(!r.body.includes('password'));
  }
  assert.equal((await failing(()=>{throw Error('must not fetch')})({...hook(),body:'x'.repeat(128*1024+1)})).statusCode,413);
});

test('HQ identity is required; webhook signature never grants reviewer privileges',async()=>{
  let calls=0;const service={list:async()=>{calls++;return {messages:[]}}};
  const handler=createHandler({config,service});
  const event={rawPath:'/v1/feedback-mail',requestContext:{http:{method:'GET'}}};
  assert.equal((await handler(event)).statusCode,403);
  event.requestContext.authorizer={iam:{userArn:hqPrincipal+'-wrong'}};
  assert.equal((await handler(event)).statusCode,403);assert.equal(calls,0);
  event.requestContext.authorizer.iam.userArn=hqPrincipal;
  assert.equal((await handler(event)).statusCode,200);assert.equal(calls,1);
  assert.equal((await createHandler({config:async()=>({enabled:false}),service})(event)).statusCode,503);
});

test('normalization bounds text and never renders HTML or downloads attachments',()=>{
  const m=normalizeEmail({...email,text:'x'.repeat(40001),subject:'s'.repeat(501)},id,recipient);
  assert.equal(m.body.length,40000);assert.equal(m.subject.length,500);assert.equal(m.truncated,true);
  const html=normalizeEmail({...email,text:null,html:'<script>steal()</script>',attachments:[{url:'https://internal'}]},id,recipient);
  assert.equal(html.htmlOnly,true);assert.ok(!html.body.includes('<script>'));assert.equal(html.attachmentCount,1);
});

test('real PostgreSQL roles enforce separation, replay safety, optimistic review and atomic audit',async()=>{
  const db=new PGlite();
  try {
    await db.exec('CREATE SCHEMA karpilo; CREATE ROLE karpilo_runtime; CREATE ROLE karpilo_reviews_public;');
    await db.exec(await readFile(new URL('../../020_feedback_mail.sql',import.meta.url),'utf8'));
    const tx=(context,fn)=>db.transaction(async c=>{
      await c.exec(context==='ingest'?'SET LOCAL ROLE karpilo_feedback_mail_ingest':'SET LOCAL ROLE karpilo_feedback_mail_reviewer');
      await c.query("SELECT set_config('karpilo.mail_context',$1,true)",[context]);return fn(c);
    });
    const service=mailService(tx),m=normalizeEmail(email,id,recipient);
    await service.ingest(m);await service.ingest({...m,id:randomUUID(),body:'Replay replacement'});
    let list=await service.list();assert.equal(list.messages.length,1);assert.equal('body' in list.messages[0],false);
    assert.equal((await service.get(m.id)).message.body,email.text);
    await assert.rejects(tx('ingest',c=>c.query('SELECT body FROM karpilo.feedback_mail')),/permission denied/);
    for(const role of ['karpilo_runtime','karpilo_reviews_public']) await assert.rejects(db.transaction(async c=>{
      await c.exec('SET LOCAL ROLE '+role);await c.query('SELECT * FROM karpilo.feedback_mail');
    }),/permission denied/);
    const reviewed=await service.review({id:m.id,reviewed:true,expectedVersion:1,reason:'Read manually'},hqPrincipal);
    assert.equal(reviewed.version,2);
    await assert.rejects(service.review({id:m.id,reviewed:false,expectedVersion:1,reason:'Stale'},hqPrincipal),e=>e.status===409);
    await service.ingest({...m,id:randomUUID()});assert.equal((await service.get(m.id)).message.reviewed,true);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM karpilo.feedback_mail_audit')).rows[0].n,1);
    await db.exec('REVOKE INSERT ON karpilo.feedback_mail_audit FROM karpilo_feedback_mail_reviewer');
    await assert.rejects(service.review({id:m.id,reviewed:false,expectedVersion:2,reason:'Must roll back'},hqPrincipal),/permission denied/);
    assert.equal((await service.get(m.id)).message.version,2);
    await assert.rejects(service.list('-1'),e=>e.status===400);
  } finally {await db.close();}
});
