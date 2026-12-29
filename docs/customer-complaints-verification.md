# Customer complaint integration verification

## Scope and source
- Integrated GitHub `fa15d8082483f3726191a813a221117fe02d0c27` into the existing application; retained administrator navigation, seller profile, Cairo, cart/favorite shortcuts, authentication and existing database settings.
- Reviewed `LOVABLE_HANDOFF.md`, `docs/customer-complaints.md` and the review SQL against live complaint/action columns, defaults, policies and catalog eligibility helper.
- Initially no managed migration was applied; the owner subsequently authorized activation on the existing backend on 27 November 2026. See the current activation results below. No accounts, production complaints, stores, financial permissions or delivery settings were changed.

## Verified in this project
- 17 complaint validation/database tests passed in disposable reconstructed loopback PostgreSQL: exact 10/4000 limits, authenticated caller identity, participant-only replies, foreign-account denial, anonymous/unconfirmed/suspended/seller-only denial, unavailable store denial, idempotency, concurrent retries and rate limits. These use local database claims, **not managed JWTs or independent hosted Staging**.
- Final general suite: 69 passed, 55 skipped (including 11 complaint database tests that ran separately). Four retained component tests cover double-submit locking, retry identity after uncertain failure, readback after remount and fail-closed service unavailability; these mock the API and are not managed end-to-end verification.
- Signed-in requester buyer account: four profile links clicked successfully; current profile correctly marked. 28 actual-account bilingual responsive checks (profile and complaints, seven widths from 320 to 3087) passed with cart/favorites visible, RTL/LTR correct and no horizontal overflow or runtime errors.
- Confirmed the deployed backend has neither new complaint RPC. The form shows the service-unavailable state and blocks submission; no local-save fallback or invented success.
- Automatic preview build succeeded for integration commit `71f7652ddc2b5a324b628a7bb13f62130b9f0c11`. A separate stored TypeScript-check result was not available; do not report that as independently verified.

## Owner's subsequent requirements and blockers
- Owner initially required separate Staging, then explicitly approved activation on the current backend on 27 November 2026; the earlier Staging prerequisite is superseded for this activation.
- Owner does not require named buyer emails; genuine isolated test users may be used in Staging instead. Do not access unrelated real accounts or create fictional production stores to satisfy tests.
- No existing Rezqna Staging project or draft was found in accessible project/draft listings. Available tools do not create that independent project here.
- Current backend has zero eligible active stores; never activate a fictional store to satisfy a verification gate.

## Current managed activation — 27 November 2026
- Applied `drizzle/migrations/0011_customer_complaints_activation.sql` through the managed migration tool. The reviewed additive SQL was submitted without transaction-control statements; no previous migrations were replayed. Generated database types refreshed automatically.
- Verified both RPCs exist, use SECURITY DEFINER with an empty search path, deny anonymous EXECUTE and allow authenticated EXECUTE. Existing complaint tables and RLS were preserved.
- Signed in as the requester buyer through a verified temporary session: four real complaint-history requests returned HTTP 200; refresh and hard reload succeeded without runtime errors or service-unavailable messages. The UI shows no available stores and correctly disables submission.
- With the same real session, direct submission rejected a short description (`invalid_complaint`) and the nonexistent zero UUID store (`store_unavailable`). Anonymous direct history access returned HTTP 401. No test complaint was inserted and no existing data was modified.
- General suite: 69 passed, 55 skipped. Complaint subset: 10 passed, 11 isolated PostgreSQL tests skipped in this turn; their earlier local evidence remains historical, not a new managed JWT isolation result. Automatic build OK after migration.
- Successful managed submission and saved-complaint readback remain unverified because no eligible real store exists. No cross-customer managed write test or publication was performed in this turn; activation affects the shared backend immediately without requiring an app-code publication.