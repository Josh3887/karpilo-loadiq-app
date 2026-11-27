BEGIN;
CREATE ROLE karpilo_feedback_mail_ingest NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE ROLE karpilo_feedback_mail_reviewer NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT USAGE ON SCHEMA karpilo TO karpilo_feedback_mail_ingest,karpilo_feedback_mail_reviewer;

CREATE TABLE karpilo.feedback_mail (
 id uuid PRIMARY KEY,
 provider_id uuid NOT NULL UNIQUE,
 sender text NOT NULL CHECK(length(sender) BETWEEN 1 AND 500),
 recipient text NOT NULL CHECK(length(recipient) BETWEEN 3 AND 320),
 subject text NOT NULL CHECK(length(subject)<=500),
 body text NOT NULL CHECK(length(body)<=40000),
 truncated boolean NOT NULL,
 html_only boolean NOT NULL,
 attachment_count integer NOT NULL CHECK(attachment_count>=0),
 received_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 reviewed boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1
);
CREATE INDEX feedback_mail_queue ON karpilo.feedback_mail(created_at DESC,id DESC);
CREATE TABLE karpilo.feedback_mail_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 mail_id uuid NOT NULL REFERENCES karpilo.feedback_mail(id),
 actor text NOT NULL,
 reviewed boolean NOT NULL,
 reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 500),
 version integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE karpilo.feedback_mail ENABLE ROW LEVEL SECURITY;
ALTER TABLE karpilo.feedback_mail FORCE ROW LEVEL SECURITY;
ALTER TABLE karpilo.feedback_mail_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE karpilo.feedback_mail_audit FORCE ROW LEVEL SECURITY;
REVOKE ALL ON karpilo.feedback_mail,karpilo.feedback_mail_audit FROM PUBLIC;
GRANT INSERT ON karpilo.feedback_mail TO karpilo_feedback_mail_ingest;
CREATE POLICY mail_ingest ON karpilo.feedback_mail FOR INSERT TO karpilo_feedback_mail_ingest
 WITH CHECK(current_setting('karpilo.mail_context',true)='ingest');
GRANT SELECT ON karpilo.feedback_mail TO karpilo_feedback_mail_reviewer;
GRANT UPDATE(reviewed,version) ON karpilo.feedback_mail TO karpilo_feedback_mail_reviewer;
CREATE POLICY mail_review ON karpilo.feedback_mail TO karpilo_feedback_mail_reviewer
 USING(current_setting('karpilo.mail_context',true)='review')
 WITH CHECK(current_setting('karpilo.mail_context',true)='review');
GRANT INSERT ON karpilo.feedback_mail_audit TO karpilo_feedback_mail_reviewer;
GRANT USAGE ON SEQUENCE karpilo.feedback_mail_audit_id_seq TO karpilo_feedback_mail_reviewer;
CREATE POLICY mail_audit ON karpilo.feedback_mail_audit FOR INSERT TO karpilo_feedback_mail_reviewer
 WITH CHECK(current_setting('karpilo.mail_context',true)='review');
COMMIT;
