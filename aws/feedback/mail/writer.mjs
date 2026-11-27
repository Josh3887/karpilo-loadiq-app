import {validateIntake} from './service.mjs';

export function createWriter({config,service,reviewHandler}) {
  return async event=>{
    if(Array.isArray(event?.Records)) {
      const settings=await config();
      if(!settings.enabled)throw Error('Intake disabled');
      const failures=[];
      for(const record of event.Records) {
        try {
          if(!settings.queueArn||record.eventSource!=='aws:sqs'||record.eventSourceARN!==settings.queueArn)throw Error('Wrong queue source');
          if(typeof record.body!=='string'||Buffer.byteLength(record.body)>256*1024)throw Error('Invalid delivery body');
          const email=validateIntake(JSON.parse(record.body));
          if(email.recipient!==settings.recipient?.toLowerCase())throw Error('Wrong intake destination');
          await service.ingest(email);
        }catch {failures.push({itemIdentifier:record.messageId});}
      }
      return {batchItemFailures:failures};
    }
    // The HTTP proxy cannot turn request.body into a top-level SQS Records event.
    if(event?.rawPath==='/v1/feedback-mail/resend')return {statusCode:404,body:'{}'};
    return reviewHandler(event);
  };
}
