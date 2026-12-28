# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

It holds the rules. The reasons, history and incident write-ups behind them live in `docs/` — **read the matching doc before changing that area**:

| Area | Doc |
| --- | --- |
| Order status, checkout, `place_order`, payments ledger | `docs/orders-and-payments.md` |
| Delivery pricing, localities, shipping settings | `docs/delivery-pricing.md` |
| Product form, product writes, variant groups and axes | `docs/products-and-variants.md` |
| Admin layout, phone support, nav, admin colour, visual verification | `docs/admin-ui.md` |
| Logo, wordmark, hero, keyframes, scroll reveals | `docs/brand-and-motion.md` |
| Open work, known bugs, catalogue data problems | `docs/known-gaps.md` |

`DESIGN.md` is the visual system (tokens in its frontmatter; `.impeccable/design.json` is its sidecar) and `PRODUCT.md` is product truth (users, positioning, claims that must not be made). Both are maintained by the Impeccable skill (`/impeccable document`, `/impeccable init`) — update them when the system changes.

## Commands

```bash
npm run dev        # next dev (http://localhost:3000)
npm run build      # next build
npm run start      # serve the production build
npm run lint       # eslint (flat config, eslint-config-next core-web-vitals + typescript)
npm run typecheck  # tsc --noEmit
npm run test       # vitest run (unit)
npm run test:watch # vitest in watch mode
npm run test:e2e   # playwright test (needs `npx playwright install chromium` once)

# a single test
npx vitest run src/features/checkout/lib/shipping.test.ts   # one file
npx vitest run -t "haversine"                               # by test name
npx playwright test e2e/order-creation.spec.ts -g "<title>" # one E2E test
```

`npm run lint` reports 7 pre-existing errors (as of 2026-12-04, mostly `react-hooks/set-state-in-effect` and `no-explicit-any`). A clean lint is not the bar for unrelated work; do keep new code clean.

**Testing.** Vitest covers pure logic in a node env (`src/**/*.test.ts`); Playwright covers E2E (`e2e/`). The registries described below are import-free on purpose so they test with zero mocks — keep them that way (icons go in a sibling `*-icons.ts`).

**Playwright never touches the real database.** `e2e/stub-supabase.mjs` is a PostgREST stub and `playwright.config.ts` points `NEXT_PUBLIC_SUPABASE_URL` at it for *both* the browser and the Next server — checkout submits through a Server Action, so `page.route()` cannot intercept it. The `webServer` runs `next build && next start`, not `next dev` (the React Compiler's per-route first-request compile flakes past timeouts). The app serves on port **3100** (`E2E_PORT`), the stub on **54999**; outside CI both `reuseExistingServer`, so kill a stale server after changing app code or the run tests the old build. Sign-in is a stubbed session cookie (`e2e/session.ts`).

Regenerate DB types after any schema change (committed, not generated at build):

```bash
npx supabase gen types typescript --project-id <ref> > src/shared/types/database.types.ts
```

## Stack

Next.js 16 App Router (React 19, React Compiler via `reactCompiler: true`), TypeScript strict, Tailwind v4 (CSS-first, `src/app/globals.css`, no tailwind config), shadcn/ui "new-york" — components live under **`@/shared/components/ui`, not** the `@/components/ui` alias in `components.json`. Supabase (auth, Postgres, Storage, Realtime), TanStack Query, Zustand, Zod v4, react-hook-form, Cloudflare Turnstile. Resend is a dependency but not wired up.

**Arabic-first and RTL:** `<html lang="ar" dir="rtl">`, Cairo font, **all user-facing strings (including validation messages) are Arabic.** Use logical `start`/`end`, **never `left`/`right`**, anywhere in this codebase.

## Architecture

### Routes

- `src/app/(customer)/` — public storefront; layout fetches `getNavigationCategories()` and wraps `WishlistProvider`, `Header`, `Footer`, `MobileBottomNav`, `CompareBar`.
- `src/app/admin/` — the layout is a **client** component, so it cannot guard auth. **Each admin page guards itself** (`getUser()` → `profiles.role !== "admin"` → redirect; see `src/app/admin/page.tsx`). Every admin mutation calls `requireAdmin()` (`src/features/admin/lib/require-admin.ts`).
- `src/app/auth/` — Supabase auth flows plus route handlers `auth/confirm` and `auth/sign-out`.
- Catalogue URLs: `/[category]/[subcategory]` (two-level self-referencing `categories.parent_id`) and `/product/[slug]`.

`src/proxy.ts` (Next 16's renamed middleware) → `updateSession()` in `lib/supabase/proxy.ts` refreshes the session cookie. **Its redirect-unauthenticated block is commented out on purpose** — guests can browse, protection is per page. `src/lib/supabase/middleware.ts` is a dead scaffold copy (wrong env var name, still redirects); edit `proxy.ts`, not it. Admin identity = `profiles.role === "admin"`; RLS uses the `is_admin()` Postgres function.

### Four Supabase clients — pick deliberately

| Factory | File | Use for |
| --- | --- | --- |
| `createClient()` (browser) | `lib/supabase/client.ts` | client components, Realtime channels |
| `createClient()` (server, cookie-bound) | `lib/supabase/server.ts` | Server Actions and request-scoped reads where **session / RLS** matters |
| `createStaticClient()` | `lib/supabase/server.ts` | ISR pages, `generateStaticParams`, `sitemap.ts` — no cookies |
| `createAdminClient()` | `lib/supabase/admin.ts` | must bypass RLS. Falls back to the publishable key when `SUPABASE_SERVICE_ROLE_KEY` is unset, silently losing the bypass — **check the env var before relying on it** |

`createStaticClient()` on user-scoped data silently returns nothing (anon). The cookie-bound client in a static page opts the route out of static generation.

### Data access

- `src/services/server/*` — read-only RSC/ISR fetchers on `createStaticClient()`; return `[]`/`null` on error rather than throwing. `products.ts` is the hub (`*, brand:brands(*), category:categories(*), images:product_images(*)`).
- `src/services/client/*` — the same reads from the browser via TanStack Query.
- `src/features/*/actions/*.ts` — `"use server"` mutations. Return `{ success, message }` / `{ error }` (toasted via `sonner`), never throw, and end with explicit revalidation.
- `src/actions/` (login, signup, checkout) predates the feature folders.
- Feature modules: `src/features/<domain>/{actions,components,hooks,context,constants}`. One-off route components live in `_components/` next to the page; shared layout/UI in `src/shared/`.

### Cache invalidation

Storefront pages are ISR (`revalidate = 3600` for home, product, featured, offers, best-sellers; `60` for subcategory listings; `0` for wishlist). **Any mutation that changes catalogue data must revalidate the affected paths.** Product writes go through `src/features/admin/products/lib/revalidate-product.ts`, which covers the product page, listings, `/sitemap.xml` and — via `siblingSlugs` — every variant sibling (each embeds the others' prices).

### Realtime

`useNotifications` subscribes to INSERTs on `notifications` and writes rows into the React Query cache with `setQueryData`. A new Realtime feature needs its table added to the Supabase publication. `notifications` is a single global admin feed with **no recipient column** — customer-facing messages (e.g. payment instructions) belong on the page, not there.

## Rules by area

### Database ownership — the database writes these, application code never does

- `order_status_history` — written only by `log_status_change_trigger`. An app insert duplicates every transition. Columns are `id, order_id, status, notes, changed_by, created_at` (no `previous_status`/`new_status`).
- `orders.payment_status` / `orders.amount_paid` — derived from `order_payments` by `sync_order_payment_totals_trigger` on every `orders` write.
- `localities.straight_km` — recomputed by `localities_set_straight_km` when `lat`/`lng` change. Origin changes go through `update_delivery_settings()` (one transaction).

### Single sources of truth, mirrored in SQL — change the TS and the SQL in the same commit

| TS (import-free, unit-tested) | Postgres mirror |
| --- | --- |
| `features/orders/constants/order-status.ts` | `enforce_order_status_transition()`, `orders_status_check` |
| `features/orders/constants/payment.ts` | `orders_payment_status_check`, `orders_payment_method_check`, `derive_payment_status()` |
| `features/checkout/lib/shipping.ts` (`haversineKm`) | `haversine_km()` |
| `features/products/constants/variant-axes.ts` (`normalizeAxisValue`) | `normalize_axis_value()` (`normalize_color_name` is a wrapper) |

Other single sources: `features/admin/products/schema.ts` + `toProductRow()` (every admin write to `products`), `lib/pricing.ts` (offer maths, owns `is_special_offer`), `features/admin/components/nav-items.ts` (admin nav and page titles).

**Replacing an indexed IMMUTABLE function (`normalize_axis_value`, `normalize_place_name`) requires `REINDEX` in the same migration** — Postgres neither rebuilds nor warns. Migrations that don't touch it should say so.

### Orders and checkout

- Status values are **Arabic strings**; transitions are forward-only with **no admin override**: `قيد الانتظار → تم التأكيد → جاري التجهيز → تم الشحن → تم التوصيل → مرتجع`, and `ملغي` from any state before `تم الشحن`. `ملغي`/`مرتجع` are terminal. Customers may cancel only before `تم الشحن`.
- The `orders.status` column **default is `'pending'`, which the constraint rejects** — every insert sets `status` explicitly.
- `orders` has no customer UPDATE policy; `cancel-order.ts` uses the service-role client **after** checking every ownership and business rule.
- An UPDATE on `orders` that must not silently no-op needs `.select().single()` — an RLS-blocked update returns no error and zero rows.
- **Checkout recomputes every total server-side.** The browser cart is only (product id, quantity); `createOrder` re-reads prices and rates.
- **`place_order(p_order, p_items)` writes order + items atomically, stores but does not price**, and is safe only because **EXECUTE is granted to `service_role` alone**. Never grant it to `anon`/`authenticated`.
- Checkout is **signed-in only** today (guest checkout is broken; see `docs/known-gaps.md`).

### Money

- **EGP, one formatter: `formatCurrency`** in `lib/utils.ts`. Never hand-roll currency strings; don't use `Intl` currency style (Arabic-Indic digits).
- **`formatDate` / `formatDateShort`** in `lib/utils.ts` are the only date formatters (locale `ar-EG-u-nu-latn`: Arabic months, Latin digits).
- **`order_payments` is append-only.** Never edit or delete a row; corrections and refunds are compensating negative rows (`voidPayment`).
- Payment status is **orthogonal** to order status — never add payment states to `ORDER_STATUSES`. Payment values are English tokens with Arabic labels (deliberate exception).
- `app_settings` is public-readable — **never put secrets there.**

### Delivery

- Price = `base_fee + distance_km × per_km_rate` per **size tier**; tier comes from the category tree, never from weight. One order = one trip = the **largest** tier in the cart.
- Distance = `coalesce(distance_km_override, straight_km × road_factor)`. Moving the origin needs a recompute; changing the road factor does not.
- Beyond `max_delivery_km`, refuse to quote (submit disabled, WhatsApp prompt). Free-shipping bands: an order qualifies if **any** covering band's bar is met.
- **Never quote from a failed or pending lookup** — `getCartPricing` throws on error; show "جاري حساب التوصيل" / "تعذر حساب التوصيل".
- `governorates.shipping_cost` is the fallback for a locality with no coordinates or override — don't delete it.
- `DeliveryEstimate` must stay a client component (`useSyncExternalStore` over localStorage) so `/product/[slug]` stays ISR. In `CheckoutForm`, read the governorate from a local `useState` mirror — not `form.getValues()` (not reactive) and not `form.watch()` (makes the React Compiler skip the component).

### Products and variants

- `price` is the **effective** price, `old_price` the pre-offer price; offer maths and `is_special_offer` live in `lib/pricing.ts`.
- `toProductRow` column traps: never send `fts` (GENERATED); empty `buying_price` → `null` (never `0`); `content_blocks` → `null` not `[]`.
- **Delete is a soft delete** (`is_active = false`) — `order_items` references `products`.
- **`buying_price` is the shop's cost and never reaches a browser.** Neither `anon` nor `authenticated` can read the column (migrations `20261205090000` and `20261228090000`, applied 2026-12-28), so **any `select *` or embedded `products(*)` by either role fails** with "permission denied". Storefront and customer reads name `PUBLIC_PRODUCT_COLUMNS` (`features/products/lib/public-product.ts`) and pass rows through `toPublicProduct`. The admin edit form reads the cost through the service role after `requireAdmin()` (`readCostPrice` in `features/admin/products/data.ts`) and **throws rather than loading without it** (saving would erase the cost), so it needs `SUPABASE_SERVICE_ROLE_KEY`. A new column the storefront or admin needs goes into `PUBLIC_PRODUCT_COLUMNS` **and** both roles' grants in the same commit (`public-product.test.ts` checks they agree). The admin form uses `AdminProduct`.
- Images upload **browser-direct to Storage** (`lib/storage.ts`); Server Actions cap the body.
- Spec keys and axis keys are matched by **exact string** (`groupSpecifications()`); use the per-category suggestions, never a parallel vocabulary.
- Each variant is its own `products` row with its own URL, **indexable and self-canonical**. Swatches must be real `<Link>`s, never client state; out-of-stock variants stay linked.
- In `ProductForm`, `onInvalid` must use the **errors argument**, not `formState.errors` from the closure; `FIELD_TABS` (`lib/form-tabs.ts`) must list every form field (typecheck enforces it).
- **Never fabricate an axis value**, and no variant prompt, placeholder or error may name an axis that is not the group's own. The axis is picked from the product's own `specifications`.
- Axis presentation resolves `variant_axes` row → `AXIS_REGISTRY` → `{ kind: 'text' }`; `getAxisRegistry()` never fails closed.
- **Group only when members share one spec sheet and differ in exactly the declared axes.**

### UI conventions

- **Design rules enforced by convention only:** no one-sided bar on a rounded box (`border-r-4` on a card — use a full border plus a tint); no eyebrow or kicker above a heading.
- **Admin:** touch sizing comes from `.admin-touch` in `globals.css` — don't re-solve per component (add `min-h-11` only on bare elements with no `data-slot`). Tables become card lists below `md` (`lg` for shipping), never a sideways scroll. **Pages must not render their own `<h1>`** — the admin header supplies titles. Unbuilt destinations and buttons are `ready: false` / disabled with `قريباً`, never silently inert. Use `primary` / `success` / `destructive` tokens — **never the old `#4EA674` green or raw `gray-*`**. Status pills come from `STATUS_COLORS` / `ADMIN_STATUS_COLORS`.
- **Brand:** `src/app/favicon.ico` is the client's real logo — don't replace it. `BrandWordmark` paths are generated (`wordmark-paths.ts`) — regenerate, never hand-edit. `--brand-*` colours are for identity only.
- **Motion:** all keyframes in `src/app/motion.css`, all behind `motion-safe` / reduced-motion. **Never split Arabic into per-letter spans to animate it.** Keyframes animate `transform`, never the `translate`/`scale` properties. Ghost/outline button hovers are `primary-soft`, never `accent`. Counts go through `CountBadge`.

## Database and migrations

Tables: `products`, `product_images`, `product_groups`, `variant_axes`, `categories` (self-referencing), `brands`, `orders`, `order_items`, `order_status_history`, `order_payments`, `governorates`, `localities`, `locality_aliases`, `free_shipping_rules`, `app_settings`, `profiles`, `wishlists`, `notifications`. Search goes through the `search_products(search_term, limit_count)` RPC, not ILIKE. Arabic columns are suffixed `_ar` and are what the UI renders. Storefront sections are driven by `is_active`, `is_featured`, `is_best_seller`, `is_special_offer`, `is_new`.

- Migrations live in `supabase/migrations/`, forward-only. No local Supabase stack; the CLI is not linked. **Don't generate a baseline schema dump.**
- **Never run `npx supabase db push`.** Remote history carries different version numbers (migrations were applied via the Supabase MCP `apply_migration` tool, which stamps its own timestamp), so `db push` would re-run everything. Apply new migrations with `apply_migration` and keep the `.sql` file as the tracked record.
- **`revoke … from public` does not lock out `anon` on Supabase** (default privileges grant to `anon`/`authenticated` directly). Revoke by role name and verify with `has_function_privilege('anon', 'public.fn(args)', 'execute')`.
- `btrim(x)` strips spaces only, not newlines.

## Environment

`.env.local` (gitignored, no `.env.example`):

| Var | Notes |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://zhpkzslvzifaaehdfnha.supabase.co` (ref `zhpkzslvzifaaehdfnha`, eu-central-1) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` key |
| `SUPABASE_SERVICE_ROLE_KEY` | secret; **leave unset rather than a placeholder** — `admin.ts` does `SERVICE_ROLE \|\| PUBLISHABLE`, so junk breaks the fallback. Required by checkout (`place_order`) and order cancellation |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | must match the secret in Supabase Auth → Attack Protection; Supabase (not this app) verifies the token |
| `NEXT_PUBLIC_BASE_URL` | `http://localhost:3000` locally; prod `https://www.alharmaingroup.com` |

Turnstile is verified only by Supabase inside `signInWithPassword`/`signUp`; a missing token is rejected client-side, an invalid one only if captcha is enabled in Supabase. Remote images are limited to `**.supabase.co` and `images.unsplash.com` in `next.config.ts` — add new hosts there.
