<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

<!-- AGENT-MEMORY:BEGIN -->
- UI is the Codex Next.js app ported verbatim into `src/sanaa/*` (own CSS, `// @ts-nocheck`); `next/link`/`next/navigation` map to `src/sanaa/next-shim.tsx`, so code stays diffable against the source repo.
- `/` renders sanaa Home; legacy pages use `src/routes/$.tsx`. Persisted delivery pages use named routes under the authenticated layout so they load verified scoped data, never DemoProvider orders or numeric UI IDs.
- Catalog (stores/products) and accounts come from Lovable Cloud via `src/sanaa/lib/catalog.ts`, merged into DemoProvider state; numeric UI ids map from store slug `store-N` and product sku `N-image` so the ported UI stays unchanged.
<!-- AGENT-MEMORY:END -->

- Delivery commands use authenticated server functions and narrow database RPCs; no service-role client is used, because membership, immutable money and transactional offer rules must hold for direct API calls too.
- Delivery command receipts and a transaction advisory lock serialize manual writes and capacity decisions; this deliberately favors correctness over throughput for the manual milestone.
- Company shipment reads use projected RPC data rather than full shipment/customer rows, so guessed IDs cannot expose another company's records or unrelated customer details.
- Delivery operating hours are complete ISO-weekday schedules in Asia/Dubai for both company and service; eligibility requires continuous coverage of the immediate pickup-to-ETA interval, because readiness alone is not serviceability.
- A company's historical offer is retained without current shipment logistics; addresses and identities require its current accepted, unsuperseded work before the delivery deadline, because history is not ongoing operational authorization.
- Delivery database tests run only on disposable local PostgreSQL with reconstructed schema; never insert test business records into the managed project database.
- Delivery query keys include the verified account UUID from the authenticated route context; this prevents private cached data from being reused after account changes.
- Delivery preview uses a separate public route and in-memory fixtures with non-UUID IDs; never import delivery commands or private queries into it, so rehearsal cannot change operational records or account permissions.
- Administrator browsing reuses verified platform authorization; seller store/product management uses existing narrow RPCs with explicit stores.manage/catalog.manage permissions and administrator audit attribution, while delivery partner screens remain platform reads without company response privileges. Never broaden ownership helpers or impersonate another actor.
- Password recovery: capture PASSWORD_RECOVERY before hash consumption, verify with getUser, store only a user-id marker so ordinary sessions are not treated as recovery.
- Platform display-name compatibility lives in the browser-safe brand helper, never database identifiers or seller content; this preserves historical settings and integration keys across branding updates.
- Shared contexts live outside provider components, keeping only identities in Vite hot data so reloads cannot split providers; never cache account/state globally.

- Seller personal and bank data use owner-scoped RPCs and private Storage, never DemoProvider or browser persistence; Auth-confirmed email alone gates completion; contact phones never imply verification or trigger SMS, and draft saving cannot grant approval or payment access.

- Customer complaints use caller-scoped authenticated RPCs and in-memory idempotency keys, never DemoProvider or local persistence; server actor checks and projected participant replies prevent forged owners and internal-note disclosure.
- Complaint database tests target only disposable loopback PostgreSQL and never seed business records on the managed project; real account write tests require authorized users and a real store.
- Buyer addresses are managed only through sanaa_customer_addresses (one default via app_private.customer_account_address, delete = archive) and contact via sanaa_customer_contact_save with phone in app_private.customer_contact; email confirmation alone gates writes because SMS is not used.
- Buyer self-deletion uses only sanaa_customer_account_delete (auth.uid(), confirmation 'DELETE', single transaction); accounts with orders, complaints, reviews, extra roles or Storage objects are refused, because historical and financial records must never be deleted or FK-bypassed.
- Seller self-deletion uses only sanaa_seller_account_delete (auth.uid(), 'DELETE', one transaction) and removes the whole account including any buyer role; any store (even archived/draft), buyer history, Storage object or extra role refuses it, because stores and financial records need support review, never automatic deletion.
- Shared text navigation comes from appLinks; shopping destinations stay in header controls rather than that list, so desktop and mobile menus cannot diverge.
- Store saves go only through sanaa_save_store_with_phone (UAE phone normalized to +971 in stores.contact.phone, other contact keys kept); it must keep allowing verified administrators with stores.manage, because admin store management shares this save path.
- Catalog images go only to private catalog-media via sanaa_catalog_image_attach/remove after the store/product has a real UUID; signed-in carts/favorites and seller preferences use sanaa_shopping_state/sanaa_seller_preferences, never localStorage, because business data must survive devices and ownership must be server-checked.
- Seller avatar removal goes only through sanaa_seller_avatar_action (remove/pending/ack); the client deletes queued Storage objects and success is shown only after the server confirms they are gone, because a cleared reference with a leftover private file must stay visible and retryable.
- Card payments price and deduct in the database; test payments never confirm orders or change stock, because preview and live share one database.
