# Changelog

## Unreleased

### Feedback pipeline

- Added a separate AWS-owned feedback-email intake and HQ manual-review queue: signed Resend receiver, encrypted SQS delivery, restricted PostgreSQL writer, duplicate protection and atomic review audit. No account linking, public publishing or automatic email replies. Activation evidence is tracked separately.
- Added a reproducible mail deployment package and validation rules; preserved the deployed reviews stack and root Workspace MX.

- Keep HQ conversation selection and pagination fixed while a feedback action is saving; use the refreshed conversation version for subsequent moderation instead of a stale selection snapshot.

- Applied AWS feedback schema and restricted gateway credential; verified public empty-state and unsigned private denial. Removed temporary migration secret permissions. End-to-end UI acceptance remains open.
- Deferred calculator defects until the end per founder direction; feedback activation remains the active task.

- Added AWS-owned review/feedback conversations, consent-controlled public projection, founder replies and subscriber inbox notices; deployment acceptance remains separately recorded.
- Added HQ Reviews & Feedback workspace and AWS SigV4 adapter, with no direct provider intake.
- Recorded project-completion requirement to audit every pipeline through AWS; existing direct HQ provider adapters remain migration work.


### Documentation

- Verified Google Maps historical request charts and Twilio Verify attempt/conversion charts live after approved API activation and read permission. Billing remains separately unverified.

- Recorded founder dependency: defer PostHog event design/capture until customer
  V1 interface refinement; continue product-scoped website and app operational
  monitoring, with website traffic separate from customer and HQ activity.

### Fixed

- Corrected Google monitoring service selector and connected its registry status to live monitoring reads instead of unused customer API-key settings.

- Added bounded Google metric-read error classification; activated Monitoring API and verified live LoadIQ Twilio summary history after approved read access.

- PostHog cards and inventory now consistently identify customer event capture as deferred until V1 interface refinement.

- Google federation signing now uses only Google-supported AWS headers; bounded error classifications disclose no credentials or raw upstream bodies.

- HQ Sentry inventory filters the product project before pagination so unrelated issues cannot suppress LoadIQ results.

### Added

- LoadIQ-only Twilio Verify attempt-history adapter with fixed service attribution, bounded daily summaries and no account-wide billing fallback.

- Prepared key-scoped Google Maps monitoring and AWS federation token exchange; activation remains gated on provisioning and live verification. Shared Gemini usage is explicitly unattributed.

- HQ Redis management-history adapter for the fixed LoadIQ database, read-only server credential support, usage charts and explicit unverified billing units; read-only access and five live usage series verified on HQ.

- HQ: separate website/HQ Vercel request charts with independent access coverage and complete-hour windows; billing remains separate from request activity.

- HQ: five-minute AWS collector, 30-day retained observations, protected history endpoint, stale-collection status and website/app/HQ probe charts. PostHog capture remains deferred.

- Web HQ: fixed-tag AWS daily cost adapter and billing charts, with partial attribution,
  hourly caching and explicit empty-allocation status. Refreshed Cloudflare/PostHog
  permission notices after live successful queries; documented ingestion diagnosis.

- Web HQ: provider history charts, exact readings and visible-page refresh; explicit
  billing attribution and permission gaps instead of inferred product costs.
- Communications: separate current templates and retired originals; corrected reserved
  Resend contact-field handling. Authorized publication verified 49 current published
  templates and six superseded unpublished originals, without sending messages.

- Web HQ: chrome/red truck HQ identity, web app icons, responsive integration
  control panel and source-labelled alarm cards derived from existing observations.
  Provider access, historical issues and current alarms remain distinct.

- Web HQ: restricted PostHog project, dashboard and saved-insight inventory with
  independent access status, bounded pagination and explicit ingestion limitations.

- Web HQ: read-only Sentry organization/project inventory and unresolved issue
  metadata with endpoint coverage, pagination disclosure and private-detail omission.

- Web HQ Communications: searchable reusable Resend template library, publication
  filters, full previews, personalization and operator-reviewed single-email composer;
  paginated template reads, version checks, duplicate-prevention keys and safe previews.

- HQ: read-only Twilio account, usage, message status and Verify-service observations;
  native Mac provider observations preserving the original SwiftUI layout, templates and local operator lock.
- HQ: Resend partial-access and bounded-pagination reporting; provider redaction tests.


- Added the server-side Karpilo Weather Intelligence foundation with Google
  Weather, OpenWeather, and NWS/weather.gov provider clients, normalized
  weather types, load-window alignment, route-weather risk scaffolding, and
  provider-aligned API contract updates.
- Added Karpilo FSC Intelligence to estimate fuel surcharge coverage against
  EIA-indexed diesel cost, expose effective FSC CPM, and surface fuel budget
  delta in the Karpilo Atlas Intelligence Readout.

### Fixed

- Web HQ: added restricted Twilio API-key authentication, fail-closed credential
  selection and cached read-only observations; existing layout is unchanged.

- Web HQ: Cloudflare now uses the allowlisted AWS provider-secret reader; actual
  per-zone and DNS access determines API connectivity. Added bounded pagination,
  probe failure reporting, safe credential-store errors and observation caching.

- Web HQ: connected dedicated AWS provider-secret loading to Resend, Twilio and the
  registry; added validated Redis PING, EIA freshness and explicit Stripe test-mode
  observations, bounded caching,
  credential-store errors and visible missing-credential details.

- Hardened Google Weather endpoint construction so a base URL configured with a
  trailing `/v1` does not produce double-version request paths, and classified
  Google Weather provider errors with safe operation/path metadata.
- Clarified Karpilo Atlas readout labels and AI boundaries so Karpilo Atlas
  keeps its AI/intelligence identity while deterministic LoadIQ outputs,
  provider context, and generated AI-assisted explanations are labeled
  accurately.
- Reordered the calculator workflow around EIA fuel baseline, deadhead, pickup,
  stops, delivery, load weight, financial inputs, and the operational
  disclaimer while enforcing 24-hour schedule times.
- Consolidated overlapping load-analysis panels into a single Karpilo Atlas
  Intelligence Readout while preserving detailed calculation and gated
  intelligence sections.
- Fixed calculator appointment-window time inputs to use valid 24-hour values
  and clarified open-ended windows as start/end date context.

### Documentation

- Corrected the superseded Resend denied-key status from the verified handoff;
  documented Cloudflare read scopes, fixed zone resources and incomplete coverage.

- Added provider-aligned API contract documentation and governance for external
  integrations, including official documentation links, request/response
  boundaries, auth, privacy/security, error handling, cost controls, and
  drift-risk tracking.
- Added the Karpilo Atlas Intelligence Systems feature contract covering
  architecture, naming, tier gating, source libraries, user-owned intelligence,
  DAT/load-board exclusion, and the future single-readout doctrine.
- Added the first Karpilo Atlas Libraries source registry scaffold covering
  source authority, allowed/prohibited use, source-library categories,
  DAT/load-board exclusion, and industry association perspective
  classification.
- Added the first Karpilo Atlas Core entitlement and module-contract scaffold
  for tier-governed Core, Freight, Route, Education, and User-Owned
  Intelligence outputs.

## 2026-06-28

### Added

- Added calculator schedule/time planning inputs for deadhead origin, pickup,
  delivery, stop appointment windows, open-ended windows, 2.00-hour dwell
  defaults, user-editable planning hours/days, visible cargo weight, Google
  duration formatting, 0.25-hour planning suggestions, and 50 mph / 10-hour-day
  benchmark context through snapshot-backed fields.

### Documentation

- Added the Karpilo LoadIQ Calculator feature contract covering required
  revenue, mileage, date/time/window, load-weight, Route Intelligence duration,
  50 mph planning benchmark, 10-hour planning-day, dwell default, and user
  override rules.
- Updated the data propagation map to record the calculator time/window/load
  weight contract and its snapshot-backed implementation boundary.
- Updated calculator, Route Intelligence, and data propagation documentation to
  reflect the snapshot-backed time/window/load-weight implementation and the
  remaining first-class schema boundary.

## 2026-06-27

### Added

- Added a Google-backed route intelligence foundation for address validation,
  mileage estimates, and drive-time estimates through server-side API routes.
- Added a disabled Trimble truck-routing provider scaffold for future
  truck-specific routing inputs without requiring Trimble keys or live calls.
- Added calculator route estimate UI that keeps paid loaded miles separate from
  Google estimated route miles and only copies an estimate into paid miles by
  explicit user action.
- Added Route Intelligence support for deadhead origin, previous-delivery
  deadhead suggestions, ordered intermediate stops, Google estimated deadhead
  miles, Google estimated loaded miles, total Google estimated route miles, and
  route leg details while preserving paid loaded miles as user-entered.
- Added running-load odometer validation fields and saved-load actuals support
  for diesel fuel and DEF purchase entries through existing snapshot
  structures, without adding Supabase migrations or fuel gauge recovery work.
- Added Route Intelligence feature and API contract documentation for mileage
  terms, provider boundaries, API shapes, persistence, security, and future
  tracking/odometer concepts.
- Restored the newer authenticated app surface on top of the route-intelligence
  foundation, including dashboard routes, Fit Check, settings/profile sections,
  expense and vehicle intelligence surfaces, saved-load/report support,
  portal/account bridge pages, legal/support pages, admin/internal diagnostics,
  billing/entitlement scaffolding, Atlas/AI surfaces, weather/fuel support, and
  related product, architecture, and operations docs.

### Fixed

- Made base Route Intelligence an all-tier authenticated app capability for
  address validation, Google estimated deadhead miles, Google estimated loaded
  miles, total Google route estimates, P/U and DEL stops, and paid-vs-estimated
  mileage variance while preserving separate saved-load, report/export,
  weather, Atlas/AI, and future truck-specific routing gates.
- Corrected Route Intelligence stop handling so optional stops are freight-only
  P/U or DEL stops, with stop labels and fuel/DEF stop types removed from the
  calculator/API workflow.
- Moved end odometer, accessorials, tolls, and lumpers out of calculator
  planning inputs and into the saved-load/load-actuals workflow while keeping
  running-load origin odometer capture.
- Formatted EIA fuel price entry/display to a two-decimal fuel-price value and
  kept paid loaded miles separate from Google estimated route miles.
- Added server-only owner/admin build access through `LOADIQ_OWNER_EMAILS`
  without removing normal subscription and entitlement gates for regular users.
- Centralized the owner/admin build-access override across billing, report,
  admin, internal harness, AI/Atlas, and route-intelligence gate paths while
  keeping normal subscription gates intact for regular users.
- Restored calculator revenue basis controls for RPM versus load gross,
  FSC-in-gross handling, linehaul derivation, EIA fuel context, and deterministic
  LoadIQ intelligence output while preserving route mileage separation.
- Wired recovered calculator result intelligence surfaces so ResultsPanel now
  renders the existing Atlas freight intelligence surface and entitlement-gated
  weather profitability risk panel, with disabled/unavailable states and no fuel
  gauge, load weight, provider expansion, or static asset changes.
- Reconciled package manifests for recovered runtime imports used by Sentry,
  Upstash Redis, OpenAI, Stripe, and server-only module guards.

### Notes

- `GOOGLE_MAPS_API_KEY` is required for live Google Address Validation and
  Routes API calls.
- No Supabase migrations, billing changes, or environment files were changed.
- No Supabase files, native iOS/Android files, public assets, or marketing
  assets were restored in this recovery pass.
- HQ integrations now open dedicated product pages with usage, cost-coverage and alarm panels. Cloudflare is limited to karpilo-liq.com; shared company cost/message data is excluded pending attribution.
- Communications adds Resend Sent/Received folders, product-domain message readers, reviewed template revisions and bounded file/image attachments. Saving does not publish; delivery still requires explicit review. Source templates are correctly labeled published/unpublished originals.

## 2026-11-16 — HQ workspace restructure

- Separated executive Overview from Integrations directory; consolidated records, market references and policy navigation.
- Added Health Center, functional local feature/banner/policy draft workspaces, workflow schematics and consolidated usage charts.
- Added newsletter block/template-copy studio with sandbox previews and export; retained retired Resend originals.
- Deferred subscriber behavior and PostHog capture. Documented live-source coverage and publication/enforcement gaps.
- Preserved existing provider adapters, founder authentication, customer app and native app boundaries.
