import {SecretsManagerClient,GetSecretValueCommand} from '@aws-sdk/client-secrets-manager';
import pg from 'pg';
import {createHandler} from './handler.mjs';
import {mailService} from './service.mjs';
import {createWriter} from './writer.mjs';
const sm = new SecretsManagerClient({region:'us-east-2'});
let cached, expires=0, pool;
async function config() {
  if (process.env.FEEDBACK_MAIL_ENABLED !== 'true') return {enabled:false};
  if (!cached || Date.now()>expires) {
    const arn = process.env.FEEDBACK_MAIL_SECRET_ARN;
    if (!/^arn:aws:secretsmanager:us-east-2:337058058945:secret:karpilo-feedback\/mail-/.test(arn??'')) throw Error('Dedicated mail secret required');
    const value = await sm.send(new GetSecretValueCommand({SecretId:arn}));
    cached = JSON.parse(value.SecretString); expires = Date.now()+60000;
  }
  return {...cached,enabled:true,hqPrincipal:process.env.REVIEWS_HQ_PRINCIPAL_ARN,recipient:process.env.FEEDBACK_MAIL_RECIPIENT,queueArn:process.env.FEEDBACK_MAIL_QUEUE_ARN};
}
async function transaction(context,run) {
  const settings = await config();
  if (!pool) {
    const u = new URL(settings.connection);
    if (u.protocol!=='postgresql:' || u.search || !settings.ca || decodeURIComponent(u.username)!=='karpilo_feedback_mail_gateway') throw Error('Invalid mail database configuration');
    pool = new pg.Pool({host:u.hostname,port:Number(u.port)||5432,database:u.pathname.slice(1),
      user:decodeURIComponent(u.username),password:decodeURIComponent(u.password),
      ssl:{rejectUnauthorized:true,ca:settings.ca,servername:u.hostname},max:2,connectionTimeoutMillis:4000,idleTimeoutMillis:10000});
  }
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const {rows} = await db.query('SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user');
    if (!rows[0] || rows[0].rolsuper || rows[0].rolbypassrls) throw Error('Unsafe database role');
    await db.query(context==='ingest'?'SET LOCAL ROLE karpilo_feedback_mail_ingest':'SET LOCAL ROLE karpilo_feedback_mail_reviewer');
    await db.query("SELECT set_config('karpilo.mail_context',$1,true)",[context]);
    await db.query("SET LOCAL statement_timeout='5000ms'");
    const result = await run(db);
    await db.query('COMMIT'); return result;
  } catch(error) {await db.query('ROLLBACK');throw error;}
  finally {db.release();}
}
const service=mailService(transaction);
const reviewHandler=createHandler({config,service});
export const handler=createWriter({config,service,reviewHandler});
