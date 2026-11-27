# Continuation audit — 2026-11-27

AWS Primary is reconnected and verified as account337058058945. Fresh evidence:

- Existing feedback stack UPDATE_COMPLETE; Lambda active, reviews enabled. The old
  migration function remains reserved concurrency0 with no inline secret policies.
- Customer build33 failed; build34 succeeded. Running ECS task25 uses the exact
  build34 image sha256:23504854f7206ad41bd157fc7e686c8d4d2ed526796276feb2055e366d000ac3,
  with AWS_REVIEWS_ENABLED=true. Its S3 customer-release source archive is now absent;
  do not rebuild from the legacy root application tree.
- Signed private AWS feedback read200: zero threads/replies. Authenticated
  hq.karpilo-liq.com/api/aws/feedback also returns200 through existing founder
  credentials and the authorized Vercel share-link flow. No auth was weakened.
- Website feedback preview /api/reviews returns200, empty, no-store. Consent,
  publication/withdrawal and subscriber conversation acceptance still need proof.
- Joshua approved separate manual email intake and split receiver/writer. Implemented
  raw-body Svix verification, encrypted SQS delivery, restricted PostgreSQL mail roles,
  duplicate protection, atomic review audit and the separate HQ email queue.
- Runtime quota is10 concurrent Lambda executions. SQS decouples receiver/writer;
  maximum writer polling concurrency2. No NAT was added.
- Resend browser account verified by matching all three domain IDs. Included receiving
  address selected: feedback@feotri.resend.app. Custom-domain creation was rejected
  by the existing plan limit; no upgrade or DNS change was made. Root MX remains
  smtp.google.com priority1. Existing server key has receiving read access.
- Initial mail stack rolled back on a two-resource SQS policy statement. Fixed to
  separate policies. All seven retained queues/secrets/log groups imported successfully
  into karpilo-feedback-mail-active; corrected deployment is UPDATE_COMPLETE.
  No queues, secrets, subscriber data or original feedback resources were deleted.
- No configured CloudTrail trail was found. This limits retained audit evidence.

Validation:87 HQ tests,8 intake tests (including PostgreSQL permissions/atomic rollback),
2 controlled React interaction regressions, production HQ build and intake bundles passed.
Rendered fixture tests passed at1280px and390px, with escaped mail text and no horizontal
scroll. cfn-lint1.61.0, cfn-guard3.4.0 and AWS ValidateTemplate passed; first deployment
still exposed the provider-specific SQS policy limitation described above. ESLint remains
unavailable in HQ; successful build does not claim lint passed.

Activation verified: migration020 applied; migration reserved concurrency0 and inline
policies empty. Mail receiver/writer enabled and SQS mapping Enabled. Resend receiving
webhook eaa15f95-5a12-4b2b-9b4f-bccb72e5be65 registered; credentials stored server-only.
Signed AWS mail GET200 and authenticated HQ mail GET200 both return empty queues.
HQ preview deployment dpl_FYx3XX1AVUWyNem6fpygeDg8aYor is READY at commit
bfaf132c38554fb74ada4461df4a439c3e48293b on feature/karpilo-loadiq-hq-spec-20261114.

Email acceptance passed on November27: approved Workspace recipient map copies only
feedback@karpilo-liq.com to feedback@feotri.resend.app and retains original delivery.
Sent one approved synthetic message from the connected LoadIQ Workspace account.
Resend email e2911bff-fb0d-4dc0-8142-5c402d45e4b5 reached authenticated HQ as
fd39e493-59cb-498d-b2ad-4a9e7cece624. Normalized plain text matches; Gmail inserted
a transport line break. Manual review returned200/version2; stale version1 returned409.
Webhook msg_3Mi0l7mXRJuV3blhW0Gyp5JhFmh has two confirmed200 attempts (original and
explicit replay); one record remains with unchanged content and reviewed/version2.
No test mail was published or linked to a subscriber. Original Google delivery is
configured but separate destination-mailbox receipt has not been independently proven.

Subscriber acceptance passed using the existing signed-in business test account.
The preview alias had pointed to old deployment dpl_9sYzv2ALg62mohYT3TMtwCJjCK2S
and returned404 for /account/feedback. After verifying compiled routes and authentication,
reassigned only karpilo-loadiq-isolated-test-preview.vercel.app to the existing READY
feedback candidate dpl_5Hfsivw5nexJQtfyE6yr51Ar33Y7. No rebuild or ECS change.
Private thread5df1a53a-1761-4868-8fb2-5e6887048010 reached HQ; approved reply
c2e41e92-0a88-48c5-a73c-e8395cd7770f appeared in the same subscriber inbox. Mark read
cleared its unread indicator; replaying the reply request returned duplicate=true.
Approved synthetic review0846fd67-715e-4baa-92e2-5c56d49570ff stayed absent while
pending, entered the public test projection after moderation, then became private at
version3 after UI consent withdrawal. Public feed returned200/empty/no-store; attempting
to republish without consent returned409. Test review remains private.
Protected website preview /api/reviews also returned200/empty/no-store after withdrawal.
Production karpilo-liq.com /reviews and /api/reviews still return404: website public
rollout remains outstanding, and rendered website publication was not verified in this
run. Existing source archive recovery and stale Support-page feedback address remain
follow-up work; do not rebuild from the unrelated legacy root.
One authorized synthetic test email was sent and retained as a reviewed test record.
Calculator defects remain deferred.

---

# Current activation checkpoint — 2026-11-16

Josh directed continuing task 1 and deferred all five calculator defects until the end.
The prior approval block is resolved for the scoped feedback activation.

- Additive migrations 015/019 committed successfully; restricted feedback login stored server-only.
- Stack update completed with gateway enabled and migration concurrency fixed at zero.
- Removed all inline migration-role policies, including master-secret/KMS and target-secret access.
- Live public endpoint returned HTTP 200 with an empty review list; unsigned private endpoint returned HTTP 403.
- Authenticated HQ/customer acceptance and feedback email ingestion remain open.
- Verified archived billing source SHA256 matches 6d082e2c8b45b5ca9fa5ebadd9187ce514960914316980a2b8799d008d8d4bee; feedback patch applied cleanly.
- Paired customer build 33 is in progress; source archive SHA256 0100b88f263a3bb060c06474fb43ebd7834f4bcfb879a0322fe96e265545a6f2.
- stack.json now records enabled gateway, disabled migrator and removed secret permissions.

The historical checkpoint below is preserved as history, not current activation status.

---

# Feedback pipeline — implementation and activation status

2026-11-16. Customer source baseline is the verified archived billing candidate;
local feature commit66790da4f5942ba1cdeaa87b086003141ff31999. Apply customer-app.patch
to that matching baseline, not to the unrelated legacy GitHub application tree.

## Passed
- Customer production build;82 integration tests, including five feedback security tests.
- HQ production build;86 existing tests.
- Website production build with new reviews page and AWS-only public projection.
- RLS tests cover account isolation, public field restrictions, consent withdrawal,
  stale moderation, duplicate request keys and atomic reply/inbox/audit rollback.

## Actual AWS state
- Stack karpilo-feedback-active-20261116 exists; API endpoint
  https://s70q3nwhb0.execute-api.us-east-2.amazonaws.com.
- Gateway is deliberately disabled: AWS_REVIEWS_ENABLED=false. No claim of a working
  live review list, subscriber reply delivery or publication is made.
- Migration Lambda was disabled with reserved concurrency0 after approval review blocked
  further privileged deployment. The isolated RDS feedback schema was NOT migrated.
- Existing source migration015 was absent in the live database; the runtime feedback
  flag was also absent. The attempted migration rolled back on its prerequisite check.
- Dedicated database secret exists but restricted login provisioning has not completed.
- HQ preview branch has HQ_AWS_FEEDBACK_GATEWAY_URL configured. Customer and website
  live releases have not been replaced. No main branch, DNS, MX or live billing changes.
- Earlier stacks karpilo-feedback-20261116 and karpilo-feedback-runtime-20261116 rolled
  back due to artifact transfer and account concurrency constraints. No quota increase.

## Explicit approval blocker
Automatic approval review rejected the CloudFormation update because it provisions
persistent IAM access, a database-login secret, gateway permissions and temporary access
to the isolated RDS master secret/KMS key. It judged broad pipeline authorization
insufficient for this privileged configuration. No alternate execution path was used.

Concrete remaining privileged action: apply additive migrations015/019 to
karpilo-isolated-test; create the restricted feedback login and moderator/public roles;
store only that login and CA in karpilo-feedback/gateway-active; retain scoped HQ
execute-api permission; enable the gateway after live permission/rollback tests.
The migrator needs temporary master-secret access, must be disabled afterward, and its
master-secret policy should be removed after successful migration acceptance.

## Other unfinished acceptance
- Resend receiving is disabled on all three domains. Feedback email ingestion needs a
  verified receiving/Workspace forwarding path into AWS; no MX or forwarding changes
  were made. Existing account/general mail must remain separate.
- Rendered browser and authenticated end-to-end acceptance remain open. No synthetic
  review was published to a public site, and no subscriber message/email was sent.
- Pair and deploy customer frontend/backend, deploy HQ page and website page, then prove
  submission → AWS → HQ reply → same subscriber inbox and consented public review.

## Deployment source
stack.json is the proposed inline-source CloudFormation template, including the blocked
prerequisite correction. It is not a statement that this exact revision is deployed.
Its gateway source is a gzip/base64-packed build of the reviewed TypeScript patch to
fit connector request limits. Lambda decompresses this fixed repository-owned bundle;
it does not load external executable content. Credentials are never embedded.
