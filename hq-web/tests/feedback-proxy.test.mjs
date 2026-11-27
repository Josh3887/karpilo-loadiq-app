import test from 'node:test';
import assert from 'node:assert/strict';
import {feedbackProxy} from '../lib/aws-feedback-proxy.mjs';

test('feedback adapters pin AWS paths, sign queries, require same-origin writes and hide upstream errors',async()=>{
  const previous={...process.env},original=global.fetch;
  process.env.HQ_AWS_FEEDBACK_GATEWAY_URL='https://example.execute-api.us-east-2.amazonaws.com/v1/feedback';
  process.env.AWS_ACCESS_KEY_ID='fixture';process.env.AWS_SECRET_ACCESS_KEY='fixture';
  const calls=[];
  global.fetch=async(url,options)=>{calls.push({url:String(url),options});return Response.json({messages:[]});};
  try {
    const request=path=>new Request('https://hq.example.test'+path);
    assert.equal((await feedbackProxy()(request('/api/aws/feedback?offset=50'))).status,200);
    assert.equal(calls[0].url,'https://example.execute-api.us-east-2.amazonaws.com/v1/feedback?offset=50');
    const id='00000000-0000-4000-8000-000000000001';
    assert.equal((await feedbackProxy(true)(request('/api/aws/feedback-mail?id='+id))).status,200);
    assert.equal(calls[1].url,'https://example.execute-api.us-east-2.amazonaws.com/v1/feedback-mail?id='+id);
    assert.match(calls[1].options.headers.authorization,/AWS4-HMAC-SHA256/);
    assert.equal(calls[1].options.redirect,'error');
    assert.equal((await feedbackProxy(true)(request('/api/aws/feedback-mail?id=../../other'))).status,400);
    const write=new Request('https://hq.example.test/api/aws/feedback-mail',{method:'POST',headers:{origin:'https://evil.test'},body:'{}'});
    assert.equal((await feedbackProxy(true)(write)).status,403);assert.equal(calls.length,2);
    global.fetch=async()=>Response.json({password:'private-fixture'},{status:409});
    const stale=await feedbackProxy(true)(request('/api/aws/feedback-mail'));
    assert.equal(stale.status,409);assert.ok(!(await stale.text()).includes('private-fixture'));
    process.env.HQ_AWS_FEEDBACK_GATEWAY_URL='https://evil.test/v1/feedback';
    assert.equal((await feedbackProxy(true)(request('/api/aws/feedback-mail'))).status,502);
  } finally {
    global.fetch=original;
    for(const name of ['HQ_AWS_FEEDBACK_GATEWAY_URL','AWS_ACCESS_KEY_ID','AWS_SECRET_ACCESS_KEY']) {
      if(previous[name]===undefined)delete process.env[name];else process.env[name]=previous[name];
    }
  }
});
