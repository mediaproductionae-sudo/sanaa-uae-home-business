# Seller profile verification — 25 November 2026

## Source and preserved behavior
Integrated the existing seller-profile form from GitHub commit `0dd4c181c28b09b4a622e5617f5636f929370c53`, retaining the current Rezqna design, Cairo, stable hot contexts, account-backed role checks, administrator store controls, buyer profile and recovery/cart behavior. Reuploaded handoff is the same requested source; the later owner decision supersedes its historical SMS instructions.

## Verification decision
Only Auth-confirmed email is required for profile completion. Contact phone format/required-field validation remains, but no SMS is sent and contact phones are not marked confirmed. Completion never grants role, licence approval, store approval or financial access. No provider or paid integration was enabled.

## Applied additions
Managed migration 0009 created owner-scoped personal/bank data and narrow RPCs with private Storage policies. Managed migration 0010 removes only the phone completion gate and retains verified email, ownership, document and field guards. Read-only managed inspection confirmed authenticated execute, anonymous denial, an email completion guard and no phone completion guard. The review-only upstream SQL is retained as historical source, not reapplied. Bucket is private, 5 MiB and MIME constrained; URLs last 60 seconds.

## Evidence
- Automatic build log latest at 2026-11-25T06:15:55Z: `build OK` (after correcting avatar state); no manual build/typecheck was run because the platform runs those checks. No independent standalone TypeScript result is claimed.
- Full Vitest suite: 73 passed, 28 skipped (delivery database suite needs its own isolated harness).
- Seller suite: 9 schema, 14 disposable PostgreSQL and 3 UI tests passed. Local PostgreSQL was reconstructed on loopback port 55432, never connected to managed credentials. Tests cover two sellers, buyer/anonymous/suspended denial, field spoofing, email-only completion with unconfirmed phone, IBAN, VAT/TRN, owner paths, immutable references and rejected file kinds.
- Actual authenticated buyer session: private seller RPC denied with 42501, no profile records written.
- Authorized actual seller session: changed only preferred language through the form, saved draft, reloaded and read the same value in a second fresh signed-in browser. Restored the original draft and verified all draft fields match; no roles, passwords, bank values or approval statuses changed. No private record or credential captured in screenshots/logs.
- Isolated seller UI fixture flow: draft save/readback after reload and email-only completion with phoneConfirmed=false; Arabic and English each at 1440×1000, 820×1180, 390×844. No horizontal overflow or page errors. Fixture checks are not evidence of a real seller completion.

## Remaining gates
- A second actual seller JWT isolation check is not complete; the two-seller claim/RLS tests are local only.
- Actual avatar attachment upload, signed download, refresh and second-session readback passed on 25 November at 06:30 UTC with owner permission; see attachment evidence below. No artificial bank certificate was uploaded.
- Actual inbox/link confirmation and complete-profile submission with full real seller details are unverified. The authorized account's email was already confirmed.
- No SMS test applies under the owner's email-only decision.
- Publication is withheld pending the remaining real-account/private-document checks; no deployed-commit claim is made.

## Universal isolation review — 25 November 2026, 06:23 UTC

Owner clarified that the rule must apply to every seller, not named accounts. Read-only inspection confirms both private tables have RLS enabled, owner SELECT uses the authenticated seller actor, and all private file policies are scoped to that actor folder. Every other Storage policy is constrained to a different bucket; no broader policy bypass applies to the seller profile bucket. Existing save RPC derives ownership from the authenticated actor, rejects owner overrides, and never accepts an arbitrary seller ID. No migration or permission broadening was necessary.

Added two symmetric regression tests: both sellers cannot read, overwrite or delete each other’s private rows; neither can read, alter, delete, upload into or attach the other’s private files. Seller suite now has 28 passing tests (16 disposable database, 9 schema, 3 UI). These tests use arbitrary local identities, not actual account email exceptions. The second actual seller JWT and real upload checks remain unverified; this does not change the universal enforcement already present. Publication remains gated by the earlier real-attachment verification.

## Owner-approved real attachment test — 25 November 2026, 06:30 UTC

Uploaded a non-personal 128×128 PNG through the avatar field on the authorized actual seller account. Saved the draft through the UI, refreshed the page and confirmed the exact image rendered. Opened a fresh authenticated browser context and confirmed saved image readback. Clicked the saved-attachment button and confirmed the image rendered via the temporary signed link. An independent signed-out context was denied both signed URL creation and direct downloading for that same object. No session tokens, private data or signed URLs were printed or captured.

Cleanup ran in a finally block: restored the original draft and asserted every draft field matches, removed only the uploaded test object through the owner’s authenticated Storage API and confirmed its subsequent download fails. No existing attachments were deleted and no bank, role, password or approval values were changed. An initial image-load timing assertion was retried after waiting for image decoding; cleanup was verified on both runs.

The original handoff’s second actual seller JWT check is still unverified: no second account was supplied, and the owner instead requested universal enforcement, which is already deployed and regression-tested with arbitrary local seller identities. No publication is claimed in this attachment-test turn.
