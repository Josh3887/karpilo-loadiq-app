"""Explicit, additive mail migration. Deploy disabled; remove temporary IAM after use."""
import json
import os
import pathlib
import ssl
from urllib.parse import quote, unquote, urlparse
import boto3
import pg8000.dbapi


def handler(event, context):
    if event != {'operation': 'apply-020-isolated-feedback-mail'}:
        raise ValueError('Explicit mail migration operation required')
    sm = boto3.client('secretsmanager', region_name='us-east-2')
    master = json.loads(sm.get_secret_value(SecretId=os.environ['MASTER_SECRET_ARN'])['SecretString'])
    target = json.loads(sm.get_secret_value(SecretId=os.environ['TARGET_SECRET_ARN'])['SecretString'])
    password = target.get('password') or unquote(urlparse(target['connection']).password)
    host = 'karpilo-isolated-test.cjyiueiayw8w.us-east-2.rds.amazonaws.com'
    ca = pathlib.Path('/opt/python/us-east-2-bundle.pem').read_text()
    db = pg8000.dbapi.connect(host=host, port=5432, database='karpilo_isolated_test',
        user=master['username'], password=master['password'],
        ssl_context=ssl.create_default_context(cadata=ca), timeout=15)
    try:
        cur = db.cursor()
        cur.execute('SELECT pg_advisory_xact_lock(831072620)')
        cur.execute("SELECT to_regclass('karpilo.feedback_threads'), to_regclass('public.karpilo_migrations')")
        if any(value is None for value in cur.fetchone()):
            raise ValueError('Existing feedback schema and migration ledger required')
        cur.execute("SELECT version FROM public.karpilo_migrations WHERE version='020_feedback_mail'")
        applied = cur.fetchone() is not None
        if not applied:
            sql = pathlib.Path('/var/task/020_feedback_mail.sql').read_text()
            cur.execute(sql.replace('BEGIN;', '', 1).rsplit('COMMIT;', 1)[0])
            cur.execute("INSERT INTO public.karpilo_migrations(version) VALUES('020_feedback_mail')")
        cur.execute("SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname='karpilo_feedback_mail_gateway'")
        role = cur.fetchone()
        if role is None:
            cur.execute('CREATE ROLE karpilo_feedback_mail_gateway LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS')
        elif role[0] or role[1]:
            raise ValueError('Unsafe existing mail role')
        cur.execute("SELECT 'ALTER ROLE karpilo_feedback_mail_gateway PASSWORD ' || quote_literal(%s::text)", (password,))
        cur.execute(cur.fetchone()[0])
        cur.execute('GRANT CONNECT ON DATABASE karpilo_isolated_test TO karpilo_feedback_mail_gateway')
        cur.execute('GRANT karpilo_feedback_mail_ingest,karpilo_feedback_mail_reviewer TO karpilo_feedback_mail_gateway')
        connection = 'postgresql://karpilo_feedback_mail_gateway:' + quote(password, safe='') + '@' + host + ':5432/karpilo_isolated_test'
        sm.put_secret_value(SecretId=os.environ['TARGET_SECRET_ARN'], SecretString=json.dumps({'connection': connection, 'ca': ca}))
        db.commit()
        return {'applied': True, 'alreadyApplied': applied, 'schema': '020_feedback_mail', 'credentials': 'stored-server-only'}
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
