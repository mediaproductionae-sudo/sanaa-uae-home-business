# Shared state after preview updates

## Rule

Every screen must continue to read the same account, cart and selected language after a preview update. No screen may replace missing context with a fabricated account or private data.

## Code review and outcomes

- Root wrapper (`src/routes/__root.tsx`): QueryClient → LanguageProvider → DemoProvider → header, Outlet, footer. Correct provider nesting, unchanged.
- DemoProvider/useDemo (`demo-state.tsx`): fixed in `ed78158` by moving context identity to `demo-context.ts`. Account, cart, session timers and data stay in the provider, not a global cache. Consumers outside the provider still fail explicitly.
- Header, footer, AppLinks and delivery navigation (`site-chrome.tsx`, `delivery/navigation.tsx`): read these shared providers through the same imports. Correct; no separate account context or unwrapped rendering path.
- Home, product cards, catalog search/filters, store/product details, categories, favorites, cart, registration/login/auth, profile, orders and complaints (`home.tsx`, `demo-page.tsx`, `$.tsx`): share the root providers. Correct after the demo-context fix.
- All seller sections, store/product editors, image fields, translation fields, license attachments, order/reply dialogs and store/product deletion confirmation (`seller-dashboard.tsx`, `seller-editors.tsx`, `translation-editor.tsx`, `license-field.tsx`, `confirm-store-removal.tsx`): same shared providers. Local form state does not create a second context. Correct after shared-context fixes; permissions and save/delete commands unchanged.
- All legacy administration sections, tables, charts and decision dialogs (`admin.tsx`): same root providers. Correct after shared-context fixes; no change to settled records or administrative decisions.
- Trust strip, About panel, loading text, not-found screen and password request/reset (`trust-strip.tsx`, `site-chrome.tsx`, `not-found.tsx`, `password-recovery.tsx`): consume the same language provider. Correct after language-context fix.
- Persisted delivery loading/failure states, company list/detail/members, contracts/services/coverage/rates, hours forms, eligible orders/preparation/quotes, shipment queues/details, assignment/reassignment and company response dialogs (`delivery/components.tsx`, `hours.tsx`, authenticated delivery routes): use shared language and root navigation context. Their private queries retain verified actor-scoped keys and authenticated layout Outlet; no change to operational commands.
- Isolated delivery preview (`delivery/preview.tsx`, public preview route): uses the same language provider but its own in-memory rehearsal state by design. Correct; not merged with private operational data.
- LanguageProvider/useLanguage/ContentText/LanguageSwitch (`language.tsx`): found the same refreshable-module context-identity risk for both language and server-render mode. Moved identities to `language-context.ts`, retaining only context objects in Vite hot data. Language choices, storage keys, content, account flags and routing behavior unchanged.
- Persistence module (`sanaa/lib/i18n/store.ts`): not a refreshable component module; preserves the existing language cookie/storage keys and RTL/LTR updates. No change required.
- Background account/catalog sync, inactivity countdown and refresh: run inside DemoProvider and therefore use its single value. No extra context instance; unchanged.
- Browser library clients, delivery server-function modules and migrations: searched for useDemo/useLanguage/createContext dependencies; no React context dependencies in these server/database paths. Their authorization and records are outside this failure mechanism and were not changed or live-write-tested.

## Evidence

- `bunx vitest run src/sanaa/components/demo-context.test.tsx src/sanaa/components/language-context.test.tsx src/sanaa/components/seller-control.test.tsx src/sanaa/components/password-recovery.test.tsx src/delivery/components.test.tsx src/delivery/loader.test.ts src/delivery/preview-state.test.ts src/test/app-routing.test.tsx`: **8 files, 22 tests passed**.
- Prior bug reproduction: actual user's `/login` tab displayed the root error screen. After fix the same tab returned `loginFormVisible: true, errorVisible: false`.
- Browser regression `/tmp/browser/context-fix/check.py`: independently reevaluated DemoProvider and useDemo modules interoperate; login, language switch and recovery navigation passed without page errors.
- Browser sweep `/tmp/browser/context-sweep/check.py`: **18 public screens and 29 actual-administrator screens** passed without page errors. Independently reevaluated LanguageProvider/useLanguage modules retained `en:Sign in` rather than falling back to Arabic.
- Actual administrator identity confirmed on profile before protected checks; no account/business/operational writes made.
- Latest automatic preview build: **build OK**.

## Limits

- Real catalog is empty; actual-product checkout, license upload/download, settled order details and persisted shipment detail/acceptance/reassignment were not exercised. Their context-consuming code was reviewed, not claimed as live end-to-end verified.
- Recovery email receipt/password-change completion remains unverified. No account password was changed.
- No separate manual TypeScript command, full database/concurrency rerun, or publication was performed for this crash fix/sweep. The operational and SQL code is unchanged.
- One of two connected preview viewers responded to the live-tab inspection; the other timed out, so it was not verified.
- All existing permissions, settings, fixtures, paid/sent/refunded/closed records and database schema were left untouched.