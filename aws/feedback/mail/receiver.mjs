import {SecretsManagerClient,GetSecretValueCommand} from '@aws-sdk/client-secrets-manager';
import {SQSClient,SendMessageCommand} from '@aws-sdk/client-sqs';
import {createHandler} from './handler.mjs';
const sm=new SecretsManagerClient({region:'us-east-2'});
const sqs=new SQSClient({region:'us-east-2'});
let cached,expires=0;
async function config() {
  if(process.env.FEEDBACK_MAIL_ENABLED!=='true')return {enabled:false};
  if(!cached||Date.now()>expires) {
    const arn=process.env.FEEDBACK_MAIL_SECRET_ARN;
    if(!/^arn:aws:secretsmanager:us-east-2:337058058945:secret:karpilo-feedback\/mail-provider-/.test(arn??''))throw Error('Dedicated provider secret required');
    const result=await sm.send(new GetSecretValueCommand({SecretId:arn}));
    const value=JSON.parse(result.SecretString);
    cached={apiKey:value.apiKey,webhookSecret:value.webhookSecret};expires=Date.now()+60000;
  }
  return {...cached,enabled:true,recipient:process.env.FEEDBACK_MAIL_RECIPIENT};
}
const receive=createHandler({config,service:{ingest:async email=>{
  const queueUrl=process.env.FEEDBACK_MAIL_QUEUE_URL;
  if(!/^https:\/\/sqs\.us-east-2\.amazonaws\.com\/337058058945\//.test(queueUrl??''))throw Error('Dedicated delivery queue required');
  const result=await sqs.send(new SendMessageCommand({QueueUrl:queueUrl,MessageBody:JSON.stringify(email)}));
  if(!result.MessageId)throw Error('Mail enqueue not acknowledged');
  return {accepted:true,queued:true};
}}});
export async function handler(event) {
  if(event?.rawPath!=='/v1/feedback-mail/resend'||event.requestContext?.http?.method!=='POST')
    return {statusCode:404,body:'{}'};
  return receive(event);
}
