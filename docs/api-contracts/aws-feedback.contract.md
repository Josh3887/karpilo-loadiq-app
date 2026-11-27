# AWS ratings, feedback and public reviews

## Authority and boundaries

AWS PostgreSQL owns threads, publication decisions, founder replies and audit events.
App and HQ commands terminate in AWS. The website reads only the public projection.
No app-to-HQ or website-to-HQ data bridge exists in this implementation.
Private feedback, public-review submissions, general correspondence and account mail
are separate concepts. No existing private invitation response is automatically public.

## Requests and identity

- App: authenticated Cognito owner, same-origin mutations, existing account limiter,
  maximum ten submissions per account per day. `POST /api/aws/account/reviews` accepts
  a UUID requestId, kind, displayName (80), optional rating (1–5), body (4000), and
  publicConsent. Review submissions require explicit consent and a rating.
- HQ: founder-authenticated same-origin adapter signs AWS requests with SigV4.
  `GET /v1/feedback?offset=0` and `POST /v1/feedback` require AWS_IAM. The Lambda also
  verifies the pinned HQ principal from API Gateway's authorization context.
- Reply: action=reply, id, requestId, body. A unique thread/request key makes retries
  idempotent. Reply and audit record commit atomically. The reply record is the durable
  feedback inbox notification; there is no separate delivery queue to lose.
- Moderation: action=moderate, id, publication=published|withheld, reason,
  expectedVersion. Stale decisions fail with409. Publication requires author consent;
  withdrawing consent immediately removes a review from the public query.
- Public: `GET /v1/reviews?offset=0` returns only id, display_name, rating, body,
  created_at. Dedicated PostgreSQL role lacks private columns/reply-table permissions.

## Responses, errors and cost bounds

Private lists contain up to50 threads and an explicit nextOffset. Public lists contain
up to20 reviews. Inbox reply list is bounded to100 newest replies. No-store everywhere
ensures withdrawal is not obscured by a public cache. Missing configuration and database
errors are failures, never successful empty inventories. Errors400/403/404/409/429/503
are distinguished; raw database exceptions and credentials never reach the UI.
Gateway has API Gateway throttles,15-second Lambda timeout, two DB connections per
warm runtime and five-second SQL statement timeout. Existing account concurrency quota
is used; no quota increase was requested. Logs retain30days and omit message bodies.

## Email boundary

### Manual intake decision — 2026-11-27

Joshua selected a separate HQ queue for manual review. Email is untrusted correspondence,
not a subscriber identity or review submission. The additive `020_feedback_mail.sql`
stores intake and review audit in the existing AWS PostgreSQL database. Separate
ingest/reviewer roles have no access to subscriber conversations or public reviews.
Split Lambda receiver/writer handlers use the existing HTTP API, keeping provider credentials
and signature validation out of HQ. No duplicate account or review pipeline is added.

- `POST /v1/feedback-mail/resend` verifies the raw body with Svix, including timestamp
  freshness. Only `email.received` is processed. A configured exact receiving address
  must match both the signed event and the fetched email. Other events/recipients are
  acknowledged without storing content. Claimed From/Reply-To never establishes identity.
- The backend retrieves `/emails/receiving/{email_id}` from the fixed Resend origin.
  Redirects are rejected; response bytes and duration are bounded. Persisted fields:
  provider email ID, claimed sender, recipient, subject, text, received timestamp,
  attachment count, content truncation flag, review state/version. No attachment download,
  HTML rendering, automatic replies, account linkage, AI processing or publication.
  HTML-only messages retain a visible plain-text placeholder; their content remains
  in the provider mailbox for manual inspection. This is an explicit initial limitation.
- The receiver verifies/fetches outside the VPC and writes to encrypted SQS. The writer
  runs inside the existing VPC; it has no provider key. The receiver has no DB secret.
  SQS releases receiver concurrency before persistence at the shared account limit10.
  Writer batches are size1, max concurrency2, visibility180seconds, max receives5,
  encrypted DLQ and14day retention. HTTP200 means durably queued, not yet persisted.
  SQS failures use partial-batch retry; DLQ alarms require investigation and redrive.
- Provider email ID is unique. Duplicate events preserve the existing record and review
  state. Database failures remain on SQS for retry; enqueue failures return503. Oversized/invalid bodies
  return413/400; invalid signatures return401; temporary provider failures return503.
- `GET /v1/feedback-mail` lists50 summaries with nextOffset; `?id=<uuid>` loads one body.
  `POST /v1/feedback-mail` marks reviewed/unreviewed with expectedVersion and reason.
  AWS_IAM plus the pinned HQ principal protect both routes. Audit and state commit
  atomically; stale versions return409. HQ uses same-origin mutations and no-store.
- Proposed content limits: webhook128KiB, fetched response2MiB, retained text40000
  characters, subject500, sender500. No message bodies or sender addresses in logs.
  General/account mail is excluded by exact destination routing, not subject heuristics.
- Deployment must configure a dedicated Resend receiving destination and Workspace
  forwarding for feedback only, while preserving the existing root MX. Receiving is
  not claimed active until a real forwarded test has been observed in AWS and HQ.

Source: `aws/feedback/mail/`, `020_feedback_mail.sql`, HQ `FeedbackMailQueue.jsx` and
`/api/aws/feedback-mail`. Credentials stay in AWS Secrets Manager. Enabling the handler
requires the additive migration and a dedicated non-superuser login.
The additive mail stack leaves the existing reviews stack unchanged.
The selected architecture was approved by Joshua on2026-11-27. Existing disabled
migration019 machinery must not be silently re-enabled.

Official receiving/signature references (verified 2026-11-27):
- https://resend.com/docs/dashboard/receiving/introduction
- https://resend.com/docs/webhooks/verify-webhooks-requests
- https://resend.com/docs/api-reference/emails/retrieve-received-email

SDK examples have changed across versions; use the pinned Svix verifier directly and
test signature freshness/tampering rather than copying an older Resend SDK signature.

Existing template address: feedback@karpilo-liq.com. Website feedback previously pointed
to support; the change introduces the dedicated address. Mailto is not ingestion proof.
Resend receiving was verified disabled on all three domains on2026-11-16. Existing
On2026-11-27, a feedback-only Workspace recipient map was enabled with original
delivery retained. One authorized synthetic message and its webhook replay were
verified through AWS and HQ; duplicate replay preserved one reviewed record. Root MX
was not replaced. See DEPLOYMENT-STATUS.md for identifiers and remaining acceptance.
Inbound mail must never be attached to an account merely by a claimed From header;
verified account association is required. General/account email must not enter this queue.
Founder replies currently create app inbox notices only; no email is automatically sent.

## Source and migration

- Customer release baseline: archived billing candidate SHA256
  6d082e2c8b45b5ca9fa5ebadd9187ce514960914316980a2b8799d008d8d4bee.
- Additive migration019, RLS policies, restricted moderator/public roles, private import
  of existing invitation responses. Existing lifecycle migrations remain intact.
- Customer source changes retained in `aws/feedback/customer-app.patch`, applied to that
  baseline, plus its dedicated task branch. Do not apply to an unrelated legacy source.
- Gateway entry: customer `src/server/aws-backend/reviews-gateway.ts`; review service,
  authenticated route, app page and inbox component accompany it.
- HQ adapter: `hq-web/app/api/aws/feedback/route.js`; UI: FeedbackWorkspace.jsx.
- Website has its own task branch, `/reviews` and AWS-only `/api/reviews` projection.

## Official references and drift

- https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-access-control-iam.html
- https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-develop-integrations-lambda.html

Verify actual API Gateway IAM context, Cognito ownership, DB role inheritance and rendered
surfaces after deployment. Unit tests and successful builds do not substitute for live
authenticated acceptance. Existing direct HQ provider adapters remain outside this feature
and must be migrated/checked in the final project-wide pipeline audit.
