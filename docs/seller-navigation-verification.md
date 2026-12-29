# Seller profile navigation — 25 November 2026

## Source and scope

Integrated the `AppLinks` change from GitHub `main` source commit `f25f0aeab50bc0b56804fef58c63a43000a15360`, after comparing the exact source file and latest `LOVABLE_HANDOFF.md` section. Retained the existing administrator seller-dashboard visibility customization in `linksFor`; did not replace the whole file.

Only the signed-in seller's `/profile/` link strip is filtered to `/`, `/profile/`, `/seller/dashboard/`, with the profile link current. Header shopping icons, mobile header menu, other pages, buyer navigation, Cairo, RTL/LTR, private profile protection and database configuration are unchanged. No migration was created or reapplied.

## Verification

- `oj typecheck -b --noEmit`: exit 0.
- Automatic preview build: `2026-11-25T06:46:13Z`, `build OK`.
- `bunx vitest run`: 59 passed; 44 disposable database tests skipped because their isolated database was not configured. No managed database test records were inserted.
- Real authenticated existing seller: verified role through current account reads, without intercepted account responses; personal form displayed and no fields were saved or changed.
- 14 bilingual responsive checks at 3087×1403, 1440×1000, 1024×1366, 820×1180, 768×1024, 390×844 and 360×800. Exactly three strip links, active profile, visible shopping icons and language control, correct direction and no horizontal page overflow. Header and strip screenshots inspected.
- Six actual link clicks: home, seller dashboard and profile in each language, with expected destination and no access denial.
- Other-page seller menu retained all existing links in both languages.
- Buyer-menu regression verified using browser-only role responses; no permission changes or database writes. This buyer check was a UI fixture, not a second real seller privacy test.
- No JavaScript page errors in the browser run.

Browser scripts, logs and screenshots are temporary under `/tmp/browser/seller-navigation/` and contain no copied session credentials. Prior delivery and two-real-seller privacy workflow limitations remain documented separately; this navigation release does not claim those flows were newly verified.

## Release

Publication is requested for the saved navigation integration commit on the current platform URL. Exact deployment attribution must be checked against the publishing result; the GitHub source SHA is not the local integration SHA.