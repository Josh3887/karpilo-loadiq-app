# Feedback email intake

Approved scope: a separate HQ queue for manual review. Email cannot create an account
association, subscriber reply or public review. Existing Google Workspace/root MX and
the deployed feedback/reviews stack remain intact.

The receiver runs outside the database VPC, verifies the exact raw webhook body with
Svix, checks the exact receiving address and fetches text from Resend. It enqueues a
bounded normalized record in encrypted SQS and acknowledges only after SendMessage
succeeds. The database writer consumes that queue inside the existing VPC and uses
the existing PostgreSQL instance through a dedicated restricted login. Duplicate
provider IDs do not change content or review state. No HTML rendering or attachment
download is supported. HTML-only messages show a placeholder pointing to the original.

SQS is delivery transport, not a second authoritative datastore. It avoids synchronous
receiver/writer starvation at the account's verified ten-execution Lambda quota.
Writer polling is limited to two concurrent batches of one. Visibility180seconds
exceeds six times the25second writer timeout; five failed deliveries go to the retained
dead-letter queue. Both queues retain messages for14days. Monitor the failure alarm,
fix the cause and redrive before retention expires. Provider-fetch failures remain
HTTP503 and require provider retries/replay if exhausted. The alarm is visible to
AWS/HQ monitoring; it does not itself send notification email.

The writer also serves IAM-protected HQ list/detail/review commands through the existing
HTTP API. It pins the founder principal independently of IAM. It has no provider key.
The receiver has no database secret or account APIs. HTTP request bodies cannot become
top-level SQS invocation events. The writer validates queue ARN, destination and fields.

## Reproduce and validate

Run `npm ci`, `npm test` and `npm run build` in this directory. Runtime AWS SDK modules
are external and supplied by the Node22 Lambda runtime. Generate the additive stack
with `python3 make-template.py`. Run cfn-lint on stack.json and cfn-guard against
security.guard. These checks supplement the PostgreSQL/RLS and signature tests.

Package dist/runtime.cjs, dist/receiver.cjs, migrate.py and ../020_feedback_mail.sql
at archive root. Include the source and lockfile under source/ for recovery. Use an
immutable content-addressed S3 key and retain a source copy in Git. Never overwrite
the old customer source.zip or claim this package reconstructs that missing archive.

## Activation sequence

1. Validate the stack and review its changes. It creates mail-only resources; it does
   not update the existing reviews Lambda, database instance, routing or old migrator.
   Parameters identify the existing API/subnets/security group and the private artifact.
2. Deploy disabled (Enabled=false, AllowMigration=false). Provider secret is empty;
   database secret contains a generated password, not a usable connection yet.
3. Temporarily set AllowMigration=true, invoke only
   `{"operation":"apply-020-isolated-feedback-mail"}`, then set AllowMigration=false.
   Verify reserved concurrency0 and removal of temporary secret permissions. The
   migration checks the existing schema/ledger, adds020 once and provisions only the
   dedicated mail login. Do not rerun015/019 or enable the historical migrator.
4. Use the verified account-managed receiving address feedback@feotri.resend.app.
   Custom intake-domain creation was rejected at the existing Resend plan limit. Preserve root MX and
   existing outbound webhooks. Register only email.received at the ReceiverEndpoint.
   Put apiKey and webhookSecret in ProviderSecret through server-side secret handling;
   never put credentials in the template, browser, repository or chat.
5. Verify the receiving destination, database login and secret configuration, then enable the
   functions/queue mapping. Deploy HQ with its existing founder credentials and pinned
   AWS identity. No additional HQ provider credentials are needed.
6. Configure Workspace routing for feedback@karpilo-liq.com only to the dedicated
   intake destination. Keep its original Workspace delivery and all general/account
   mail intact. This requires authorized Workspace administration; Gmail message
   forwarding is not equivalent to a persistent routing rule.
7. Observe an explicitly authorized test email through Workspace -> Resend -> receiver
   -> SQS -> PostgreSQL -> authenticated HQ. Replay its webhook and verify one record;
   mark reviewed and verify the audit. Separately complete subscriber/review acceptance.

The source build/tests and rendered fixtures do not prove live delivery. Until all
activation checks pass, report the pipeline as prepared, not complete. Disable receipt
and queue mapping to stop processing; retain queued messages and database records.
Do not delete the database tables, secret or queues as a rollback shortcut.

## Recovery record — 2026-11-27

Initial disabled stack karpilo-feedback-mail-20261127 rolled back because an SQS
policy statement listed two resources. The corrected generator creates a separate
transport policy per queue. The seven retained queues/secrets/log groups were
imported into karpilo-feedback-mail-active; ResourceNamespace preserves their names.
MigrationFunctionName preserves the retained migration log destination. No queues,
secrets or subscriber data were deleted. Track final import/deployment state in
../DEPLOYMENT-STATUS.md. The active stack is UPDATE_COMPLETE, migration020 applied,
migration concurrency0 and temporary policies removed. Signed AWS and authenticated HQ
mail reads return200. Feedback-only Workspace forwarding is enabled with original
delivery retained. The approved test arrived in HQ; original and replay webhook
attempts returned200 and retained one reviewed/version2 record. Stale review returned409.
Subscriber feedback/review acceptance remains separate and outstanding.
