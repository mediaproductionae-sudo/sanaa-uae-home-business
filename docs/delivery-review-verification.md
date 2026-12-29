# Delivery review — 23 November 2026

## What is implemented

- Platform pages: `/admin/delivery/companies`, company UUID detail, `/admin/delivery/orders`, seller-order UUID preparation, `/admin/delivery/shipments`, shipment UUID detail.
- Company pages: `/delivery/dashboard`, `/delivery/shipments`, shipment UUID detail with server-filtered pending/accepted/expired/rejected offers and bounded pages.
- Activation commands now use `sanaa_delivery_toggle`; company/service hours use `sanaa_delivery_hours`. Other commands use `sanaa_delivery_command`. Every server function authenticates independently; each RPC checks database permissions.
- Driver operational RPC access is denied, including users retaining a global `delivery_operator` role. The UI explains that driver task assignment is not enabled. Dispatcher reads omit carrier prices and cannot mutate money or accept/reject.
- Only current accepted, unsuperseded work, before the delivery deadline, exposes full necessary pickup/drop-off address, phone and identity fields. Pending offers expose coarse locations only. Expired/rejected/superseded/completed access returns that company's historical offer fields, without items, current shipment status, private logistics, or another company's assignments.
- Company and service weekly hours must both cover the immediate pickup-to-ETA interval. Unknown hours fail closed. Every ISO weekday is explicitly configured in `Asia/Dubai`; closed days are empty arrays. Up to four same-day windows are supported. Overnight operation is expressed as adjacent daily windows ending at `24:00` and starting at `00:00`; intervals spanning breaks are rejected.
- Historical customer/shipment money remains immutable. Private license storage and existing auth settings are unchanged. No business test users, orders, contracts, or shipments were created in the managed database.

## How to use

1. Sign in with the existing platform-admin account holding `delivery.manage`, then open Delivery Management.
2. Add or approve a company. Assign a known existing account UUID to its explicit scoped role.
3. On company detail, configure **company hours**, services and **each service's hours**, exact pickup/drop-off coverage, an approved active contract/commission, rates, bounds and capacities.
4. Open Eligible seller orders. Only genuine paid, persisted, non-cancelled eligible orders appear. Enter measured dimensions and real pickup readiness/location, then approve an exact quote matching the stored delivery fee. This milestone does not invent multi-store fee splits or change customer totals.
5. Create the shipment from its persisted order items. Open its detail and manually assign an eligible service with a reason and offer expiry. Reassignment requires confirmation.
6. The company admin or operations member signs into their own account, opens the portal, selects their verified membership, and opens a pending offer to accept or reject with a reason. Data polls every ten seconds and refetches after commands. Expired offers fail closed; no scheduler is claimed.

## Verification evidence

Command:

```sh
DELIVERY_TEST_DATABASE_URL='postgres://postgres@127.0.0.1:55432/postgres' bunx vitest run src/delivery/schema.test.ts src/delivery/database.test.ts src/test/app-routing.test.tsx src/services/stores.service.test.ts
```

Final result: **4 files passed; 33 tests passed**, including 22 PostgreSQL tests. Fixtures exist only in a disposable database on loopback port 55432, reconstructed from the existing schema and delivery migrations; the test database is dropped afterwards. Tests use `SET LOCAL ROLE authenticated` and isolated database auth claims, **not real hosted JWTs**.

Coverage includes driver/global-role denial, dispatcher finance redaction, raw table RLS, historical privacy after rejection/expiry/reassignment, exact measurements/coverage, operating-hours unknown/closed/break/midnight checks, approval and acceptance revalidation, paid-order creation, immutable fees, reason requirements, idempotency/conflicts, concurrent create/assign/accept/reassign, lock-wait expiry, narrow grants, audit, and activation replay.

The automatic project build/typecheck reported `build OK` after the changes. Manual build/typecheck commands were **not run**, because this environment's instructions require using its automatic harness.

Browser command:

```sh
python3 /tmp/browser/delivery-review/check_review.py
```

At 1280×1800, 768×1024 and 390×844, Home/Stores/Products rendered and protected delivery URLs redirected signed-out visitors to `/auth`. A temporary browser-intercepted form harness rendered the actual HoursEditor, checked Arabic/English, filled controls, and blocked unspecified hours before any command. No horizontal overflow or page errors were observed in the successful run. This is **isolated UI verification**, not authenticated live CRUD or company acceptance E2E. Screenshot evidence stays in `/tmp/browser/delivery-review/`.

Live schema inspection confirmed the new service-hours column/RPC and no broad authenticated/anonymous INSERT/UPDATE/DELETE grants on delivery tables. Managed DB still has zero orders, shipments and delivery members. `lovable auth-session --json --self` failed because the requester has no matching existing account. Specific-account session approval is unavailable in this context; no user or business fixture was created to bypass it. Real JWT end-to-end verification remains blocked until an authorized existing account session and genuine eligible order are available.

## Exact changes for this review

- Managed migration: `drizzle/migrations/0006_delivery_scoped_privacy_operating_hours.sql`.
- Managed journal/snapshot: `drizzle/migrations/meta/_journal.json`, `drizzle/migrations/meta/0006_snapshot.json`.
- Generated types: `src/integrations/supabase/types.ts`.
- Delivery application files: `src/delivery/components.tsx`, `copy.ts`, `delivery.css`, `delivery.functions.ts`, `hours.tsx`, `loader.ts`, `navigation.tsx`, `schema.ts`.
- Tests: `src/delivery/database.test.ts`, `src/delivery/schema.test.ts`.
- Project notes: `AGENTS.md`, `roadmap.md`, this document.
- Earlier milestone migrations `0004_delivery_manual_operations.sql` and `0005_delivery_offer_access_hardening.sql` were preserved, not rewritten or reapplied.

## Repository and publication

The preceding milestone is already in local commit `181424a`; this review adds a separate commit without rewriting history. Local branch: `main`. Visible remotes are Lovable-managed internal storage/bundle remotes; they do not establish the configured external GitHub sync repository or its status. A read-only GitHub API check still returned `b72d9be8b9754b35a41930684126d6d848354330` for `mediaproductionae-sudo/sanaa-uae-home-business/main`. No push, force push, pull or history rewrite was performed, and external GitHub update is **not verified**.

No publishing was performed. Current preview: https://id-preview--bacb978a-a004-4476-b99e-4ee0f6a00824.lovable.app