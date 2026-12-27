# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev        # next dev (http://localhost:3000)
npm run build      # next build
npm run start      # serve the production build
npm run lint       # eslint (flat config, eslint-config-next core-web-vitals + typescript)
npm run typecheck  # tsc --noEmit
npm run test       # vitest run (unit)
npm run test:e2e   # playwright test (needs `npx playwright install chromium` once)
```

`npm run lint` currently reports ~10 pre-existing errors (mostly `react-hooks/set-state-in-effect` and `no-explicit-any`) in files unrelated to orders. Don't treat a clean lint as the bar for unrelated work; do keep new code clean.

Testing (added 2026-08-18): Vitest for pure logic in node env (`src/**/*.test.ts`), Playwright for E2E (`e2e/`). The order status state machine in `features/orders/constants/order-status.ts` is deliberately import-free so it can be unit-tested with zero mocks — keep it that way.

**Playwright never touches the real database.** `e2e/stub-supabase.mjs` is a PostgREST stub and `playwright.config.ts` points `NEXT_PUBLIC_SUPABASE_URL` at it for *both* the browser and the Next server. That matters because checkout submits through a Server Action, so the Supabase call is server-side and `page.route()` cannot intercept it. The `webServer` runs `next build && next start`, not `next dev` — the React Compiler is a per-module Babel pass that in dev lands on the first request per route and flakes past navigation timeouts.

Regenerate DB types after any schema change (types are committed, not generated at build):

```bash
npx supabase gen types typescript --project-id <ref> > src/shared/types/database.types.ts
```

## Stack

Next.js 16 App Router (React 19, React Compiler enabled via `reactCompiler: true`), TypeScript strict, Tailwind v4 (CSS-first, no tailwind config content array — `src/app/globals.css`), shadcn/ui "new-york" in `src/shared/components/ui` (note: components live under `@/shared/components/ui`, **not** the `@/components/ui` alias written in `components.json`), Supabase (auth + Postgres + Storage + Realtime), TanStack Query, Zustand, Zod v4, react-hook-form, Cloudflare Turnstile, Resend (dependency present, not yet wired up).

Storefront is Arabic-first: `<html lang="ar" dir="rtl">`, Cairo font, and **all user-facing strings are Arabic**. Match that when adding UI or validation messages.

## Architecture

### Route groups

- `src/app/(customer)/` — public storefront. Its layout fetches `getNavigationCategories()` server-side and wraps children in `WishlistProvider`, `Header`, `Footer`, `MobileBottomNav`, `CompareBar`.
- `src/app/admin/` — dashboard. The layout is a **client** component (sidebar state + `next-themes`), so it cannot guard auth; each admin page must check auth itself (see `src/app/admin/page.tsx` or `src/app/admin/shipping/page.tsx`: `getUser()` → `profiles.role !== "admin"` → redirect). Note `/admin/orders` and `/admin/dashboard` are client components with **no page-level guard** and still rely on RLS alone.
- `src/app/auth/` — Supabase auth flows plus route handlers `auth/confirm` and `auth/sign-out`.

Catalog URLs are `/[category]/[subcategory]` (two-level self-referencing `categories.parent_id`) and `/product/[slug]`.

### Four Supabase clients — pick deliberately

| Factory | File | Use for |
| --- | --- | --- |
| `createClient()` (browser) | `lib/supabase/client.ts` | client components, Realtime channels |
| `createClient()` (server, cookie-bound) | `lib/supabase/server.ts` | Server Actions and any request-scoped read where the **user session / RLS** matters |
| `createStaticClient()` | `lib/supabase/server.ts` | ISR pages, `generateStaticParams`, `sitemap.ts` — no cookies, so it is safe outside a request context |
| `createAdminClient()` | `lib/supabase/admin.ts` | backend tasks that must bypass RLS; uses `SUPABASE_SERVICE_ROLE_KEY`, falling back to the public key when unset. Used by `features/orders/actions/cancel-order.ts` (customers have no UPDATE policy on `orders`). Check `process.env.SUPABASE_SERVICE_ROLE_KEY` before relying on it — the fallback silently loses RLS bypass |

Reading user-scoped data with `createStaticClient()` silently returns nothing (no cookies → anon). Using cookie-bound `createClient()` in a statically rendered page opts the route out of static generation.

### Data-access layers (three, by intent)

- `src/services/server/*` — read-only fetchers for RSC/ISR, built on `createStaticClient()`. `products.ts` is the hub: every query re-selects the same `*, brand:brands(*), category:categories(*), images:product_images(*)` shape and returns `[]`/`null` on error rather than throwing.
- `src/services/client/*` — the same reads from the browser via TanStack Query.
- `src/features/*/actions/*.ts` — `"use server"` mutations. They return `{ success, message }` / `{ error }` objects instead of throwing (the UI toasts them via `sonner`), and end with explicit `revalidatePath()` calls.

`src/actions/` (login, signup, checkout) holds the few cross-feature actions that predate the feature folders.

### Feature modules

`src/features/<domain>/{actions,components,hooks,context}` — cart, checkout, orders, products, search, wishlist, offers, admin. Route-specific one-off components live in `_components/` next to the page. Shared layout/UI lives in `src/shared/`.

### Cache invalidation

Storefront pages are ISR: `export const revalidate = 3600` (home, product, featured, offers, best-sellers), `60` for subcategory listings, `0` for wishlist. Because of this, **any mutation that changes catalog data must revalidate the matching paths** — `update-product.ts` is the reference: it looks up the product slug and revalidates `/product/<slug>`, `/admin/products`, and `/`. Product pages additionally poll for price freshness client-side (`useRealtimePrice`, 30s interval + refetch on focus) layered over the ISR-rendered data.

### Realtime

`useNotifications` subscribes to a `postgres_changes` INSERT channel on `notifications` and pushes rows straight into the React Query cache with `setQueryData`. Any new Realtime feature needs its table added to the Supabase publication.

### Auth

`src/proxy.ts` (Next 16's renamed middleware) → `lib/supabase/updateSession` refreshes the session cookie on every non-static request. **Its redirect-unauthenticated block is commented out on purpose** — the site is browsable by guests, so route protection is per-page. (Checkout is currently signed-in only; see Known gaps.) `src/lib/supabase/middleware.ts` is a leftover scaffold copy that nothing imports (it uses a different env var name and still redirects); edit `proxy.ts`, not that file.

Admin identity = `profiles.role === "admin"`; there is also an `is_admin()` Postgres function used by RLS.

### Design system and product context (added 2026-11-20)

`DESIGN.md` (repo root) is the visual system — tokens in its frontmatter, rules in its prose — and `.impeccable/design.json` is its sidecar (ramps, shadows, motion, component snippets). `PRODUCT.md` holds product truth: users, positioning, evidence on hand and the claims that must not be made. Both are maintained by the Impeccable skill (`/impeccable document`, `/impeccable init`); update them when the system changes rather than letting them drift. Two of its rules the code enforces by convention only:

- **No one-sided bar on a rounded box** (`border-r-4` on a card or callout). Use a full border plus a tint; the leading icon carries the meaning. Heading rules on plain text are fine.
- **No eyebrow or kicker above a heading.** The heading carries its own weight.

### The admin on a phone (added 2026-11-27)

The dashboard was built desktop-only and every page rendered a document about
800px wide inside a 390px viewport. It is now verified at 360px and 390px,
light and dark, across all nine admin routes: zero horizontal overflow, zero
touch targets under 40px.

- **`.admin-touch` is how the admin gets touch-sized controls** (`globals.css`,
  under `@media (pointer: coarse)`, class applied on the admin layout root).
  The shared primitives are 36px (`Input` is `h-9`, `Button` default `h-9`,
  `size="icon"` 36 square) and the `Switch` track is 18px. The rule raises
  `min-height` on `input` / `select` / `textarea` / `[data-slot="button"]` and
  extends the switch's hit area with a pseudo-element. **Do not re-solve this
  per component** — add `min-h-11` only on bare elements the rule cannot see
  (a hand-rolled `<button>` with no `data-slot`). It keys on pointer type, not
  viewport, because a touchscreen laptop needs it and a narrow desktop window
  does not, and it is scoped so the storefront keeps its own sizing.
- **A table becomes a card list below the breakpoint, never a sideways
  scroll.** `OrdersTable`, `ProductsTable` and `TransactionTable` switch at
  `md`; the shipping tables at `lg`, because they carry more columns. Both
  renderings live in the same component and read the same row state, so they
  cannot drift. `LocalitiesTable` adds progressive disclosure: its ten columns
  collapse to the four facts the coordinate audit scans, with the editable
  fields behind a `<details>` — the audit is a scan of ~97 rows and only a
  handful get corrected.
- **Page titles come from the admin header.** `adminPageTitle(pathname)` in
  `nav-items.ts` resolves the route's title, so **a page must not render its
  own `<h1>`** — two stacked headings saying nearly the same thing cost a
  phone a third of the first viewport. A page may add a subtitle, or name the
  record being edited, which the header cannot know.
- **`src/features/admin/components/nav-items.ts` is the single source of truth
  for admin navigation**, import-free and unit-testable (icons live in
  `nav-icons.ts`, same split as `order-status.ts` / `order-status-icons.ts`).
  `AdminNav` renders it for both the desktop rail and the phone drawer so the
  two can never describe different information architectures.
- **`ready: false` marks a destination with no route yet** and renders it as a
  non-tappable row labelled `قريباً`. Five of thirteen entries were plain
  links to pages that do not exist; on a phone the drawer is the only way to
  navigate, so a 404 was a dead end. The same treatment applies to
  unimplemented buttons (`إضافة طلب`, the orders export/import/print menu):
  disabled and labelled, never silently inert.
- **The drawer is a `Sheet`, not a `fixed` div.** `shared/components/ui/Sheet.tsx`
  wraps Radix Dialog, so focus trap, Escape, scroll lock and aria come for
  free. Sides are logical (`start` / `end` / `bottom`) because the app is RTL,
  and the entrance animation is stated per direction since `slide-in-from-*`
  translates along a physical axis. Nav links are wrapped in `SheetClose` —
  closing on a pathname effect would trip `react-hooks/set-state-in-effect`.
- **Drawer state and desktop-collapsed state are two booleans.** They used to
  be one, defaulting to `true`, which is why every phone load opened with the
  sidebar covering the screen.
- **The phone lets the document scroll.** The fixed-height two-pane shell with
  an inner scroller starts at `lg`; on a phone it fights the address bar and
  strands `position: sticky`.
- **Long forms put the submit control in a sticky bottom bar below `lg`**
  (`ProductForm`). Its only save button sat above the tab strip, scrolled away
  for the whole time the admin was filling the form in.
- **Dialogs that carry real content become bottom sheets below `sm`**
  (`max-sm:top-auto max-sm:bottom-0 max-sm:translate-y-0 … max-sm:pb-safe`) —
  see `OrderDetailsModal` and `RecordPaymentDialog`.

#### Three bugs this surfaced, now fixed

- **`--switch-background` was referenced by `Switch` and defined nowhere**, so
  every toggle in the app rendered its "off" state with a transparent track: a
  bare white thumb with nothing to say it was a control. On "is this city
  deliverable?" that is not cosmetic.
- **`DialogContent`'s close button was `right-4`.** The app is `dir="rtl"`, so
  the physical right edge is the box's *start* and the ✕ sat on top of every
  dialog title. It is `end-3` now. **Reach for `start`/`end`, never
  `left`/`right`, anywhere in this codebase.**
- **`ThemeToggle`'s moon icon was `absolute` with no positioned ancestor**, so
  it laid itself out against whatever further up the tree happened to be
  positioned.

#### Admin colour and formatting

- **The admin carried a hardcoded `#4EA674` green that appears in no token,
  plus the raw `gray-*` palette DESIGN.md bans.** Both are gone from
  `src/features/admin`, `src/app/admin` and `src/features/orders`: `primary`
  (ALHARMAN navy) for active tabs, links and primary actions, `success` for
  `متوفر` / `مدفوع`, `destructive` for archive and cancel. **Do not reintroduce
  the green.** It still exists on `/account/orders/[id]`, `/account`, and in
  `PaymentInstructions` — storefront surfaces, not yet converted.
- **Order status pills come from the registry, not from a literal.**
  `STATUS_COLORS` for customer surfaces, `ADMIN_STATUS_COLORS` for the
  dashboard (which has dark mode). The customer `OrderCard` used to print
  every status in the same green, so a cancelled order announced itself in the
  success colour.
- **`formatDate` / `formatDateShort` in `lib/utils.ts` are the only date
  formatters**, same discipline as `formatCurrency`. The admin had a bare
  `toLocaleDateString()` in one table (machine locale, so an English date on an
  English server) and `"ar-EG"` in another, which emits Arabic-Indic digits
  that clash with the Latin numerals used everywhere else. The locale is
  `ar-EG-u-nu-latn`: Arabic month name, Latin digits.
- Seven order statuses need seven distinguishable hues, which four semantic
  tokens cannot supply, so `ADMIN_STATUS_COLORS` keeps the Tailwind palette on
  purpose. That is the one sanctioned exception.

#### Verifying this again

The admin pages guard themselves server-side, so an anonymous browser is
redirected and the screens cannot be screenshotted at all. Rather than relaxing
a guard, point the app at a stub: a PostgREST + GoTrue fake that answers "yes,
admin" and serves fixtures, with the session supplied as the
`sb-<first-label-of-supabase-host>-auth-token` cookie (same mechanism as
`e2e/session.ts`). Two traps worth knowing:

- **Measure before you screenshot.** A Playwright `fullPage` capture resizes
  the viewport and drops Chromium's touch emulation, so anything measured
  afterwards reports as a mouse and every `(pointer: coarse)` rule reads as
  inactive.
- **Restart the dev server after editing `globals.css`.** Turbopack served a
  stale stylesheet across several runs, which looks exactly like a rule that
  does not match.

### Brand and motion (added 2026-09-23)

**The client already has a logo** — `src/app/favicon.ico` is the ALHARMAN mark (gold triangular spiral on navy, Latin "ALHARMAN — GROUP —"). It is not a Next default; do not replace it without the owner. The Arabic wordmark is its counterpart, not a new identity.

- **`BrandWordmark` (`src/shared/components/brand/`) is outlined geometry, not text.** `wordmark-paths.ts` is Kufam (google/fonts, variable) shaped by harfbuzzjs — wght 800 for الحرمين, 600 for جروب — so the joins come from the font's GSUB. Regenerate, never hand-edit. The site ships no Kufam. `public/logo.png` (the JSON-LD `logo`) is rendered from the same paths.
- **Brand colours are `--brand-navy` / `--brand-gold*`, sampled from the favicon, and are for identity only** (wordmark, brand hero). Interface colour stays `primary` / `accent`.
- **The triangle mark is deliberately absent.** The only source is a 128px raster; a redraw would be an approximation of the client's logo. Add it to the lockup from the designer's original vector when one is supplied.
- **`src/app/motion.css` holds every keyframe.** Everything is `motion-safe:` or inside `prefers-reduced-motion: no-preference`; under reduce the hero also stops autoplaying.
- **Never split Arabic into per-letter spans to animate it** — transforms/opacity on inline pieces break the cursive joining. Animate whole words (`RotatingWords`) or the outlined wordmark.
- **Scroll reveals are CSS scroll-driven (`reveal` utility), behind `@supports`, written as longhands** — the `animation` shorthand resets `animation-timeline`. Ranges are lengths (`entry 0px entry 220px`), because a percentage leaves a tall section half-faded while it is being read. `reveal` is applied once, by `Section`; never inside a horizontal rail, whose `overflow-x` becomes the `view()` source and never advances.
- **Keyframes animate `transform`, never the `translate` / `scale` properties.** Tailwind v4's `hover:-translate-y-*` writes `translate`; a filled animation on the same property silently kills every hover lift.
- **Ghost/outline `Button` hovers are `primary-soft`, never `accent`** — `accent` is the saturated amber here, and shadcn's default made every header icon flash amber.
- **Hero slides replay their entrance via `data-active`.** `HeroCarousel` sets it on each slide frame; copy uses `SLIDE_ENTER` (`features/home/slide-motion.ts` — kept out of the `"use client"` carousel so the server-rendered `BrandHeroSlide` can import the string). The brand slide owns the page's `<h1>`.
- **Counts on cart / wishlist / bottom nav go through `CountBadge`** (amber — `sale` means urgency: discounts, offer clocks, low stock, a wishlisted heart, removals; never a count, and never "unavailable", which is muted), keyed on the count so each change replays the bump.

## Database

Tables: `products`, `product_images`, `categories` (self-referencing), `brands`, `orders`, `order_items`, `order_status_history`, `order_payments`, `governorates`, `app_settings`, `profiles`, `wishlists`, `notifications`. RPCs: `search_products(search_term, limit_count)` — search goes through this function, not ILIKE queries — and `governorate_order_stats()` (admin-only, SECURITY DEFINER).

Arabic text columns are suffixed `_ar` (`name_ar`, `description_ar`) and are what the UI renders. Product flags drive the storefront sections: `is_active`, `is_featured`, `is_best_seller`, `is_special_offer`, `is_new`.

Order status values are **Arabic strings**, enforced by the `orders_status_check` constraint: `قيد الانتظار`, `جاري التجهيز`, `تم الشحن`, `تم التوصيل`, `ملغي`, `مرتجع`, `تم التأكيد`. Note the `orders.status` column **default is still `'pending'`**, which the constraint rejects — every insert must set `status` explicitly.

### Order status state machine (rebuilt 2026-08-18)

Transitions are **forward-only** and there is **no admin override**:

```
قيد الانتظار → تم التأكيد → جاري التجهيز → تم الشحن → تم التوصيل → مرتجع
     └──────────────┴──────────────┴──→ ملغي
```

`ملغي` and `مرتجع` are terminal. Customers may cancel any time **before** `تم الشحن`.

Rules to respect when touching orders:

- **`src/features/orders/constants/order-status.ts` is the single source of truth.** It replaced seven drifting copies of the status list. It is mirrored by `enforce_order_status_transition()` in Postgres — **change both in the same commit.** Icons live in `order-status-icons.ts` so the logic file stays import-free and unit-testable.
- **Never insert into `order_status_history` from application code.** The `log_status_change_trigger` (SECURITY DEFINER, so it bypasses RLS) is the sole writer and fires on order INSERT and on every status change. An app-level insert produces a duplicate row per transition — that was the original bug. A `UNIQUE (order_id, status)` constraint keeps each step unique, which is safe because the machine is acyclic.
- The table's columns are `id, order_id, status, notes, changed_by, created_at` — there is **no** `previous_status`/`new_status` pair. The previous status is simply the preceding row.
- `orders` has **no customer UPDATE policy**, which is why `cancel-order.ts` needs the service-role client (`lib/supabase/admin.ts`). Every ownership and business rule is checked *before* that client is used.
- Any UPDATE on `orders` that must not silently no-op needs `.select().single()` — without it, an RLS-blocked update returns no error and zero rows.

Historical note: before this rebuild, the app wrote `previous_status`/`new_status` (columns that never existed), the failures were swallowed, and 18 of 33 orders had no history at all.

### Money: currency, shipping, payments (added 2026-08-22)

**Currency is EGP and there is exactly one formatter** — `formatCurrency` in `lib/utils.ts`. Do not hand-roll `` `${n.toLocaleString()} ج.م` ``; that drift is what left `ر.س` (Saudi riyal) rendering on the customer order page. It deliberately does **not** use `Intl` currency style, which emits Arabic-Indic digits that clash with the Latin numerals the rest of the site uses.

**`app_settings`** is a public-readable key/value table for site-wide values (wallet numbers, WhatsApp number, delivery origin and policy) — **never put secrets there.**

**`orders.shipping_governorate` and `shipping_city` stay free text** (an order snapshots the names it was placed under), but checkout picks from `governorates` and `localities`. `normalize_place_name()` collapses the Arabic spelling variants.

### Delivery is priced by distance (added 2026-08-23)

A flat per-governorate rate could not survive الشرقية: one row, ~34 localities, hundreds of kilometres between them. Rates are now `base_fee + (distance_km × per_km_rate)` per **size tier**.

- **`src/features/checkout/lib/shipping.ts` is the single source of truth for the maths**, import-free and unit-tested, running on both server and client so the quoted and charged numbers cannot diverge. `haversineKm` mirrors `haversine_km()` in Postgres; the tests assert against the values the database actually computed.
- **Not pure per-km.** A trip has a large fixed cost (loading an 85 kg fridge, two handlers, dispatching a vehicle). At 8 EGP/km a 2 km delivery would price at 16 EGP. The base fee is the point.
- **One order is one trip.** `resolveDeliveryTier` returns the *largest* tier in the cart, never the sum — the items share a vehicle.
- **Size tier comes from the category tree.** `أجهزة منزلية كبيرة` → `large`, `صغيرة`/`تحضير طعام` → `small`; resolution is product → category → parent → cheapest. All 41 products classify with zero data entry. **Do not price on weight** — only 29 of 41 carry `الوزن الصافي`, and bulk matters more than mass for appliances.
- **Distance is stored, not computed per request.** `localities.straight_km` is Haversine from the origin; the quote uses `coalesce(distance_km_override, straight_km × road_factor)`. The override skips the road factor deliberately — it is the admin overruling the map. Changing `delivery_road_factor` needs no recompute; **moving the origin does**.
- **`straight_km` is owned by the database** (added 2026-09-23). The `localities_set_straight_km` trigger recomputes it whenever `lat`/`lng` change, so application code never writes a distance — same discipline as `log_status_change_trigger`. Origin changes go through `update_delivery_settings()` (admin-checked SECURITY DEFINER): it upserts all five settings and calls `recompute_locality_distances()` in **one transaction**. That replaced five separate UPDATEs, which could half-move the origin and silently no-op on a missing key. `recompute_locality_distances()` is no longer executable by `authenticated`.
- **CHECKs on `localities`:** every row needs coordinates or an override (`localities_has_distance`, so the flat-rate fallback can never skip `max_delivery_km`), and coordinates must lie inside Egypt (`localities_coordinates_in_egypt`, mirrored by `isInEgypt()`). The box only catches a swapped lat/lng that lands outside Egypt — in the Delta both are ~30–31, so the admin's map link is the real check there.
- **The seeded origin was wrong.** `30.8167, 31.4333` is a rounded degree-minute value ~7.6 km north of ديرب نجم, so every distance was measured from the wrong point and then ×1.3: الزقازيق quoted 34.2 km instead of ~24.5, السنبلاوين 9.6 km instead of ~19. The fix is data, not code: paste the real pin on `/admin/shipping`.
- **Seeded coordinates are approximate and a wrong one mis-prices silently.** The admin can now edit a locality's coordinates (pasted as Google Maps' `lat, lng`, parsed by `parseLatLng`); saving a pin marks it `coordinates_verified`. The distance-sorted audit list is still the only practical check across ~97 rows.
- **Beyond `max_delivery_km` the shop stops quoting** — out-of-range beats free shipping, the submit button disables, and the customer gets the WhatsApp prompt. Accepting an order the shop loses money on is worse than refusing it.
- **`free_shipping_rules` are distance bands**, seeded empty so behaviour matches the old disabled threshold. A single global threshold would fund a 700 km trip out of a barely-qualifying order. An order qualifies when **any** band covering the trip has a bar the subtotal reaches — not "narrowest band decides", which was non-monotonic under a mis-ordered config (a nearer trip could lose free delivery a farther one got).
- **The preview never quotes from a failed or pending lookup.** `getCartPricing` (client) returns current DB prices, the subtotal the server will charge and each product's tier, and **throws** on error. The old version returned `[]` on error, which resolves to the smallest tier and showed a fridge at the small-appliance rate while the server charged the large one. Checkout and `DeliveryEstimate` show "جاري حساب التوصيل" / "تعذر حساب التوصيل" instead of a number until it resolves.
- **`governorates.shipping_cost` is now only the fallback** for a locality with no coordinates and no override. Do not delete it.
- **`locality_aliases` handles transliteration**, which no normaliser can: `Deyrab Negm` → `ديرب نجم` is not a spelling variant. 35 of 38 historical orders resolved through it; `Alex` and `قرية البرجاية` were deliberately left NULL rather than guessed.
- **`normalize_governorate_name` is now a wrapper over `normalize_place_name`.** It is indexed, and replacing an indexed IMMUTABLE function requires `REINDEX` in the same migration — Postgres neither rebuilds nor warns.
- **The product-page `DeliveryEstimate` must stay a client component.** `/product/[slug]` is ISR; reading the chosen locality from a cookie in the RSC would force dynamic rendering. It uses `useSyncExternalStore` over localStorage — a `useEffect` + `setState` version trips `react-hooks/set-state-in-effect`.
- In `CheckoutForm`, the locality select reads a **local `useState` mirror** of the governorate, not `form.getValues()` (not reactive — the field stayed permanently disabled) and not `form.watch()` (makes the React Compiler skip the component).

**Checkout recomputes every total server-side.** `createOrder` re-reads prices from `products` and the rate from `governorates`; the browser cart is treated as nothing more than a list of (product id, quantity). It previously summed the client's `item.price`, so a crafted request bought anything for 1 EGP. There is a Playwright regression test for this.

**Order and items are written atomically by `place_order(p_order, p_items)`** (added 2026-09-23). Two PostgREST inserts left 8 orders with no items when the second failed. The function **stores, it does not price** — pricing stays in `shipping.ts` — which is safe only because **EXECUTE is granted to `service_role` alone**; `createOrder` calls it through `createAdminClient()` after checking `SUPABASE_SERVICE_ROLE_KEY`. Never grant it to `anon`/`authenticated`: a browser could then submit its own totals. Side effect: the first `order_status_history` row of a new order has `changed_by = NULL` (no `auth.uid()` under the service role); `orders.user_id` still records who placed it. The E2E stub implements `/rest/v1/rpc/place_order` and signs in with a stubbed session cookie (`e2e/session.ts`).

**Checkout is signed-in only.** `createOrder` and `place_order` refuse guests, and `/checkout` redirects a guest to `/auth/login?next=/checkout` (the cart button already did). See Known gaps for restoring guest checkout.

#### Payment status is derived, never set

- **`order_payments` is an append-only ledger** and the sole input to `orders.payment_status` and `orders.amount_paid`. `sync_order_payment_totals_trigger` recomputes both on **every** write to `orders`, so application code cannot set them — whatever it sends is overwritten. Same discipline as `log_status_change_trigger` owning `order_status_history`.
- Because it fires on every `orders` write, **changing `total` re-derives payment status.** Adding shipping to a paid order correctly drops it back to `partially_paid`; without that the shop silently under-collects.
- **Never delete or edit a payment row.** Corrections and refunds are compensating **negative** rows (`voidPayment` does this), which preserves `recorded_by` and the original timestamp — the two things that make a dispute resolvable later.
- **`src/features/orders/constants/payment.ts` is the single source of truth**, import-free and unit-tested, mirroring `orders_payment_status_check`, `orders_payment_method_check` and `derive_payment_status()`. **Change the TS and the SQL in the same commit.** Icons live in `payment-icons.ts`.
- **Values are English tokens with Arabic labels in the registry** — the one deliberate departure from the order-status convention, because the column already held `unpaid`/`paid` behind a live constraint and these map onto what a gateway (Paymob/Fawry) would return.
- **Payment status is orthogonal to order status.** An order is legitimately `جاري التجهيز` *and* `مدفوعة جزئياً`. Do not add payment states to `ORDER_STATUSES` — it would turn 7 states into ~28 and break the acyclicity that `UNIQUE (order_id, status)` depends on.
- Shipping an unpaid order is **warned about, not blocked** (`OrdersTable`'s confirm dialog). A hard rule would make a trusted-customer COD order unshippable, and the storefront advertises الدفع عند الاستلام.
- The partial unique index on `(order_id, reference)` catches the "admin submitted the same transfer twice" mistake; `recordPayment` turns the 23505 into an Arabic message.

**Customer payment instructions live on the page** (`/order-success/[id]` and `/account/orders/[id]`), not in `notifications`. That table has **no recipient column** — it is a single global admin feed — and checkout supports guest orders with no user account, which a per-user feed could never reach.

**`updateOrderStatus` now calls `requireAdmin()`.** It was an unguarded exported Server Action relying solely on whatever `orders` UPDATE policy exists in the dashboard.

### Admin product authoring (added 2026-08-19)

Full-page create and edit at `/admin/products/new` and `/admin/products/[id]/edit`, plus a content-image library at `/admin/products/media`. The old `UpdateProductModal` / `useUpdateProduct` / `update-product.ts` trio is gone — there is now exactly one write path for product details.

- **`src/features/admin/products/schema.ts` is the single source of truth** for what a product form can contain. `toProductRow()` maps it to columns; anything writing `products` from the admin should go through it.
- **`price` is the *effective* price; `old_price` is the pre-offer price.** All offer maths lives in `lib/pricing.ts` (`normalizeOfferPricing` / `toOfferFormValues`), which also owns `is_special_offer` — `getOffers()` selects on that flag alone, so it must move with `old_price`.
- `contentBlockSchema` is asserted assignable to the storefront's `ContentBlock` union via `CONTENT_BLOCKS_MATCH_RENDERER`. If the editor and `content-blocks.ts` drift, **`npm run typecheck` fails** instead of blocks silently vanishing at render time.
- Column traps encoded in `toProductRow`: `fts` is GENERATED (never send it), `buying_price` is checked `> 0` (empty → `null`, never `0`), `content_blocks` must be `null` not `[]`, `features` is `text[]`, `video_urls` is an object keyed `unboxing|features|troubleshooting`.
- **`buying_price` is the shop's cost and never reaches a browser** (fixed 2026-12-28; it was readable by anyone through the API and printed in every product page). Storefront and customer reads name `PUBLIC_PRODUCT_COLUMNS` (`features/products/lib/public-product.ts`), **never `*` or an embedded `products(*)`**, and pass rows through `toPublicProduct`. Migrations `20261205090000` (`anon`) and `20261228090000` (`authenticated`) revoke table-wide SELECT and grant every other column back, so once applied, a `select *` by either role fails with "permission denied". The admin edit form reads the cost through the service role after `requireAdmin()` (`readCostPrice` in `features/admin/products/data.ts`) and **throws rather than loading without it** (saving would erase the cost), so it needs `SUPABASE_SERVICE_ROLE_KEY`. A new column the storefront or admin needs goes into `PUBLIC_PRODUCT_COLUMNS` **and** both grants in the same commit (`public-product.test.ts` checks they agree). Storefront code types rows as `Product` (no cost); the admin form uses `AdminProduct`.
- **Specification keys are suggested per category** (`actions/spec-suggestions.ts`), not free text. `groupSpecifications()` matches keys by exact string, so one `السعه` instead of `السعة` drops the row out of its group and out of the buy-box chips, and makes two products incomparable.
- **Delete is a soft delete** (`is_active = false`) — `order_items.product_id` references `products`, so a hard delete would orphan order history. Archived products get their own tab.
- **Images upload browser-direct to Storage** (`lib/storage.ts`), because Server Actions cap the request body below a typical product photo. `product_images.storage_path` is now populated so deletes remove the file too.
- Every mutation calls `requireAdmin()` (`src/features/admin/lib/require-admin.ts`) and revalidates through `lib/revalidate-product.ts`, which covers the category/subcategory listings and `/sitemap.xml` that the old action missed.

Migration `20260819090000_admin_product_image_write_access` added the admin INSERT/UPDATE/DELETE policies on `product_images` and on `storage.objects` for the `products` bucket — **both were SELECT-only, so image writes were impossible**; the 93 existing rows were created through the dashboard, which bypasses RLS. It also added a `unique (product_id) where is_primary` index (3 products had two primaries, 21 had none).

### Product variant groups (added 2026-08-23)

One physical product sold in several finishes — `SJ-58C(BK)` / `(SL)` / `(ST)` is one fridge in three colours. `product_groups` holds what the variants share (`name_ar`, ordered `axes`); each variant stays its own `products` row with its own slug, SKU, price, stock and images, carrying `group_id`, `variant_values` (jsonb, keyed by axis) and `is_group_primary`.

- **Variant URLs stay indexable and self-canonical.** Separate URLs per colour are not a duplicate-content penalty — Google supports them and publishes `ProductGroup`/`hasVariant` for exactly this. What cost rankings was that the siblings were *unlinked and unmarked*. Nothing is deindexed and no canonical points sideways.
- **`src/features/products/constants/variant-axes.ts` is the single source of truth** for axis keys and colour spelling, import-free and unit-tested, mirroring `normalize_color_name()` in Postgres — **change both in the same commit.** Verified parity across all 26 live colour values.
- **`src/features/products/lib/variant-group.ts`** is the pure grouping logic (`collapseVariants`, `pickRepresentative`). Import-free, same discipline as `specifications.ts`.
- **Collapse runs after filtering, and sorting runs after collapsing.** `ProductGrid` collapses, so every listing gets it without changing call sites. `ProductsClient` sorts *groups* by their representative, because a card advertises the representative's price — sorting raw variants would place a group at its cheapest member's position while showing a higher number.
- **Swatches must be real `<a>`/`<Link>`, never client-side state.** Crawlable internal links are the entire mechanism; a `useState` switcher would emit none. Out-of-stock variants stay linked and are only dimmed. Verified: the brand page renders 12 cards from 16 active products with all 16 variant URLs still in the HTML.
- **Axis keys reuse spec keys** (`اللون`, `السعة`) because `groupSpecifications()` matches by exact string; a parallel vocabulary would let the selector and the spec table disagree.
- `getVariantSiblings` filters `is_active` and returns `[]` for a group of one — an archived variant has no page for a swatch to link to, and a group of one must not emit a `ProductGroup` claiming a relationship that does not exist.
- **Revalidation fans out across siblings.** Each variant page statically embeds its siblings' prices, so editing one makes the others wrong for up to an hour; `revalidateProduct` takes `siblingSlugs` and every admin write supplies them.
- `is_group_primary` is **not** owned by the product form (it is absent from `ProductRowPayload`, so a save never touches it). It is set by the backfill and by `startVariantFromProduct`; there is no UI to reassign it yet.
- **"أضف لوناً جديداً"** (`actions/variant-groups.ts`) creates the group if needed, makes the source its primary, and opens `/admin/products/new?duplicateFrom=<id>` prefilled with everything except SKU, slug, meta and the axis value.

#### Phase 2 — any axis, not just colour (added 2026-08-25)

Colour was baked into seven layers. The catalogue also varies by **size** (screens at 43/55 بوصة, `السعة` at 32 لتر) and by **component** — a microwave with a grill and the same microwave without one, same colour, **one shared photo**. All three change price and none change the product information.

- **`AXIS_REGISTRY` in `variant-axes.ts` maps an axis key to a `kind` (`color` / `size` / `text`), a label and an optional schema.org property.** `variantAxisKind` **defaults to `text`**, so an axis nobody anticipated renders as a readable pill instead of a blank swatch, with no code change. Colour is the only kind needing recognition.
- **`normalizeAxisValue(axis, value)` replaces `normalizeColorName`** (now a delegate) and additionally folds Arabic-Indic *and* Persian digits, so `٤٣ بوصة` = `۴۳ بوصة` = `43 بوصة`. **The two digit blocks must be two ranges (`[٠-٩۰-۹]`)** — a single range spans U+0660–U+06F9 and swallows `٪`, `٫` and a slice of Arabic letters. It has its own test. The `axis` argument is unused on purpose: unit synonyms (`كجم`/`كيلوجرام`) must never be folded, because normalisation decides *identity*. All size intelligence is in `axisValueRank`, where a wrong answer only reorders a row.
- **SQL mirror is `normalize_axis_value(text, text)`, with `normalize_color_name` reduced to a wrapper** — migration `20260823090000` still calls it and must keep replaying. **Tatweel must stay LAST in the `translate` source string**, since it is deleted only by having no counterpart in the target.
- **`products_group_variant_norm_uniq` indexes `normalize_variant_values(variant_values)`**, replacing the raw-jsonb index. It catches *orthographic* drift only — `فضي` vs `سيلفر` are different strings and only the TS `CANONICAL_COLORS` table folds those. **Changing `normalize_axis_value` requires `REINDEX` in the same migration**; Postgres neither rebuilds nor warns.
- **`buildAxisSelectors` renders one row per axis.** Two invariants: `target` is never null (the fallback chain ends in `sortVariantMembers`, so an unavailable combination links to its nearest neighbour rather than being a dead button — crawlable links are the whole mechanism), and **options default to member order, not value order**, or the already-shipped SJ-58C colour row reshuffles on its next ISR regeneration. No `localeCompare` in that path — ICU collation differs between build server and browser.
- **Two distinct unavailable states**: out of stock (`غير متوفر`) versus combination-does-not-exist (`isExact === false`). Conflating them tells a shopper a colour is unavailable when it exists in another size.
- **`VariantGroupPanel` on the product edit page** shows members, their values, which is primary, and links between them — the answer to "how do I find the origin product?". Group creation now **requires the admin to pick the axis and the value**; the old code hardcoded colour and **fabricated `"أساسي"`** when a product had no colour, which is how two silver microwaves that differ by a grill became a colour group. A fabricated value satisfies every constraint and validator, so nothing ever surfaces it again — never invent one.
- `/admin/products/groups` lists every group over the `product_group_health` view (singletons, missing images, missing/undeclared axes, primary count). The view is `security_invoker`, so it counts what the caller may read — anon sees only published members, the admin sees archived ones too.

Migration `20260825091000_fix_mis_axed_groups` re-axed the Midea pair onto `نوع الشواية` (`بشواية` / `بدون شواية`), and `20260823090000_variant_data_hygiene` fixed what blocked all of this: **seven SKUs carried surrounding whitespace** on a UNIQUE column (three leading spaces, four trailing newlines), `RF-31FTV-DST` had three spec fields pasted from a different product, and colour had already drifted (`سيلفر`/`فضي`, `أسود`/`اسود`, `استانلس`/`استانلس ستيل`). Note `btrim(x)` strips **spaces only, not newlines** — that trap made an earlier version of the migration a silent no-op on four rows. `20260823092000_backfill_variant_groups` then grouped seven hand-verified clusters from a hardcoded SKU list; the SKU-suffix regex used to *discover* them is deliberately not shipped, because it mis-grouped `RF-31FTV` (whose members are 296 لتر and 355 لتر — different products, not finishes).

`supabase/` holds `config.toml` (project id `alharmeen-group`) and, since 2026-08-18, tracked migrations in `supabase/migrations/`. There is no local Supabase stack, and the CLI is **not linked** (no `supabase/.temp/project-ref`). The remote migration history started empty, so **don't generate a baseline schema dump**. Add forward-only migrations.

**Don't run `npx supabase db push`.** The remote history records different version numbers than the local filenames (local `20260818090000_order_status_history_integrity.sql` vs remote `20260818055857`), because migrations have been applied through the Supabase MCP `apply_migration` tool, which stamps its own timestamp. `db push` would therefore consider every local file unapplied and try to re-run all of them. Apply new migrations the same way they have been so far — via `apply_migration` — and keep the `.sql` file in `supabase/migrations/` as the tracked record.

## Environment

`.env.local` (gitignored via `.env*`, populated locally — no `.env.example` is tracked):

| Var | Notes |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://zhpkzslvzifaaehdfnha.supabase.co` (project ref `zhpkzslvzifaaehdfnha`, eu-central-1) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | modern `sb_publishable_…` key; supabase-js ^2.91 + ssr ^0.8 both accept it |
| `SUPABASE_SERVICE_ROLE_KEY` | secret, **leave unset rather than placeholder** — `admin.ts` does `SERVICE_ROLE || PUBLISHABLE`, so a junk value breaks the fallback |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | must match the secret configured in Supabase Auth → Attack Protection, since Supabase (not this app) verifies the token |
| `NEXT_PUBLIC_BASE_URL` | `http://localhost:3000` locally; prod is `https://www.alharmaingroup.com` |

The unused `lib/supabase/middleware.ts` references `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY` — that name is not the one in use.

Turnstile is only ever verified by Supabase as part of `signInWithPassword`/`signUp` (`options.captchaToken`); this app never calls `siteverify` itself. A missing token is rejected client-side in `actions/login.ts` / `actions/signup.ts`, but an *invalid* one only fails if captcha is enabled server-side in Supabase.

Remote images are restricted to `**.supabase.co` and `images.unsplash.com` in `next.config.ts`; a new image host must be added there.

## Known gaps and follow-ups

Open work, recorded so it is not rediscovered from scratch. Ordered roughly by value.

### Delivery and checkout (found 2026-09-23)

- **Guest checkout is broken and deliberately disabled.** No guest order has been written since 2026-02-14: `orders` has only an `authenticated` INSERT policy (`user_id = auth.uid()`) and no anon SELECT, so /order-success cannot show a guest their order either. Restoring it needs a guest access path for the success page (`orders.tracking_token` already exists and is unused by the app) and dropping the `user_id` requirement in `place_order`.
- **Real road distance.** Straight line × `delivery_road_factor` is still a guess. Calibrate the factor against a few known trips first; if it is still off, store an OSRM/Distance-Matrix road distance per locality (once per origin change, never per request) and drop the factor.
- **8 legacy orders have no items** (ORD-1017…1026, all 2026-02-03, the owner's own test orders from before `place_order`). Left in place; delete only with the owner's say-so.

#### Adding a variant was impossible until 2026-11-20

Between phase 2 shipping and this fix, **no variant was ever added through the admin UI** — every grouped product in the catalogue predates 2026-08-23 and was grouped by the backfill migration. Five groups were created by hand in that window and not one reached two members. The cause was three defects stacked on one flow:

- **`FIELD_TABS` in `ProductForm` did not list `group_id` or `variant_values`.** `?duplicateFrom=<id>` deliberately blanks the axis value, so the form *opens* invalid with its only error on the المواصفات tab; with no entry in the map `findTabWithError` returned undefined, the form stayed on أساسي, and saving produced a generic toast and nothing else. The map is now `Record<keyof ProductFormValues, ProductFormTabId>` in `lib/form-tabs.ts` — **a missing field is a `npm run typecheck` failure**, plus a runtime test against `emptyProductFormValues()` keys.
- **`onInvalid` read `formState.errors` from the render closure**, not the errors react-hook-form passes in, so the *first* failed submit always saw `{}` and never switched tabs at all. Always use the argument.
- **`VariantGroupEditor` rendered no validation state**, while being the only place to fill that required value. It now takes `groupError` / `valuesError` / `valueErrors` and marks the field required.

Two consequences were cleaned up with it: `createGroupFromProduct` **deletes the group it just created when the assign fails** (since superseded by the RPC below) and `describeProductWriteError` now names `products_group_variant_norm_uniq` instead of the generic "هذه البيانات مستخدمة بالفعل", which sent the owner hunting through the SKU and slug — the two fields the duplicate form already blanks.

#### Phase 3 — an axis is data, not code (added 2026-11-21)

Adding the **second** gas cooker then failed six times in two minutes (`products_group_variant_norm_uniq`, 22:34–22:36 on 2026-11-20, visible in `postgres_logs`). Three separate defects, one cause: the data model is axis-agnostic, the authoring layer was not.

**An axis carries four kinds of fact and they do not cost the same to change. Keep them apart.**

| Layer | Decides | Lives in | Cost |
| --- | --- | --- | --- |
| Identity | are two values the same value | `normalize_axis_value` + `normalizeAxisValue` twins | **REINDEX** — code only, axis-independent |
| Structure | which axes a group varies by; each member's value | `product_groups.axes`, `products.variant_values` | nothing — any key already works |
| Presentation | label, kind, schema.org property, order | **`variant_axes` table**, `AXIS_REGISTRY` as fallback | a row, by the admin, no deploy |
| Authoring | how the admin names an axis and sets a value | spec-driven picker | — |

- **`variant_axes` is presentation only.** Resolution is a **fallback chain, never a switch**: `variant_axes row → AXIS_REGISTRY → { kind: 'text', label: key }`, so an axis with no row behaves exactly as before and an axis in neither still renders. `AXIS_REGISTRY` stays in code as the seed, the compile-time default and the unit-test target. `mergeAxisRegistry` (`features/products/lib/axis-registry.ts`, import-free) **validates `kind` and `schema_property` against the unions rather than casting** — `kind` is what `VariantSelector` switches on, and an unrecognised string would match no branch and render a blank page. A row **wins whole**, so clearing `schema_property` actually clears it; inheriting the built-in would make a wrong claim to Google unremovable.
- **`getAxisRegistry()` (`services/server/variant-axes.ts`) can never fail closed** — every error path returns `AXIS_REGISTRY`. `createStaticClient()` + `cache()`, because the PDP is ISR and cookies would opt it out of static generation.
- **Every helper takes the registry as an OPTIONAL last argument** (`variantAxisKind(axis, registry?)`), so untouched call sites are unchanged by construction. Beware `axes.map(variantAxisLabel)` — the array index lands in the registry slot; typecheck catches it.
- **Nothing here touches `normalize_axis_value`, so no REINDEX was needed.** Say so in any migration that extends this area; the warning on the index invites a defensive rebuild that costs an exclusive lock for nothing.
- **Three admin-checked SECURITY DEFINER RPCs** replace multi-table writes that had no transaction: `create_variant_group` (was insert-then-assign, which orphaned a group on failure), `rename_variant_axis` (**the operation whose absence made a mistyped axis permanent** — rewrites `axes` and re-keys every member's `variant_values` *and* `specifications`), `set_variant_value` (fix a mislabelled sibling from the group panel). Re-keying cannot create a collision the unique index did not already forbid.
- **`revoke all on function … from public` does NOT lock out `anon` on Supabase.** `ALTER DEFAULT PRIVILEGES` grants EXECUTE directly to `anon` and `authenticated`, so the PUBLIC revoke leaves both. The linter flagged all three RPCs as anonymously callable; `20261121091500` revokes `anon` **by name**. Verify with `has_function_privilege('anon', 'public.fn(args)', 'execute')`.

**The axis is now PICKED from the product's own `specifications`, and its value is READ from that spec row, not typed.** `AXIS_REGISTRY`'s contract was always "an axis key IS a spec key"; picking makes it true by construction. This is what killed all three live mistakes: `axes = ['موراندي جراي']` (a colour *value* in the axis box), `نوع الشاشة` existing nowhere in the product's spec table, and the inversion — the old form asked for «قيمة هذا المنتج» two inputs from the axis name, named no product, and offered a datalist seeded from six hardcoded colour/size keys, so the owner typed the *other* product's value. A value read out of this product's spec table cannot describe a different product. Built on the existing `getSpecKeySuggestions(categoryId)`.

- **`spec_aliases` exists because the catalogue spells colour both ways** — `الألوان` on 68 products, `اللون` on 7. `axis_spec_keys()` / `axisSpecKeys()` return the candidate keys, and `axis_spec_write_key()` **updates the alias the product already uses** rather than adding a second colour row next to a stale one. Seeded for the colour pair only; `المقاس`/`الحجم` are plausibly different facts, and merging two keys that turn out to be distinct is expensive to undo.
- **`ProductGroupOption.values` carries the holder** (`{ value, productId, sku }`), so the editor lists claimed values with the SKU holding each and a link to fix it, and blocks a duplicate locally instead of waiting for a 409. The old bare `string[]` datalist was actively harmful: for a new variant *every* existing value is a guaranteed violation, so the autocomplete offered nothing but forbidden answers. Suggestions now come from the same axis in **other** groups — values that are actually available.
- **No prompt, placeholder or error in the variant UI may name an axis that is not the group's own.** The duplicate-value message said "غيّر قيمة الخاصية (اللون أو المقاس)" to the owner of a group varying by `نوع الشاشة`, and the `text` placeholder said "مثال: بشواية" for every unregistered axis. There is a test pinning that the 23505 message names no axis.
- **`product_group_health` gained `members_axis_spec_mismatch`** (spec table contradicts the switcher — customer-visible) **and `members_axis_spec_missing`** (the varying fact is absent from the spec table), split because the fixes differ, plus `undeclared_axes`. Alias-aware: the first draft reported 9 of 10 groups because it compared `اللون` against a spec recorded under `الألوان`.

**When NOT to group.** Group only when the members share one spec sheet and differ in exactly the declared axes. The three Lagermania 90×60 cookers differ by `المجموعة` *and* `عائلة المنتج` *and* colour — different models, not variants, and they must stay separate products. (This is also why toshiba-lifestyle.com groups only its freezers.)

### Variant groups — remaining admin gaps

Items 1–5 of this list were closed by the 2026-08-25 phase-2 work (group panel, groups index, per-axis selectors, health view, rename / set-primary / remove actions). What is left:

1. **No way to move a product between groups or merge two groups.** `removeFromGroup` detaches a product but leaves the group behind; `deleteEmptyGroup` (2026-11-20, on `/admin/products/groups`) removes the residue, and it refuses a group that still has a member because `group_id` is `on delete set null` and a cascade would leave products carrying `variant_values` for a group that no longer exists. *Renaming* an axis is fixed (`rename_variant_axis`, 2026-11-21); moving and merging are not.
2. **The group `<select>` still appears on every product's form**, including the majority that will never be variants. It is now secondary — the panel above it is the creation path — but it remains noise and still invites mis-grouping.
3. **`deriveGroupName` keeps the varying word** ("… 450 لتر أسود"), deliberately: guessing which token is the axis value is the same class of heuristic that mis-grouped `RF-31FTV`. It only seeds an editable field now, so this is cosmetic.
4. **Axis/spec disagreement is reported, not prevented.** `product_group_health` counts it per group (2026-11-21) and `create_variant_group` / `set_variant_value` write both sides together, but a direct `products` UPDATE can still split them. Two live rows are in that state — see Catalogue data.
5. **The axis registry has no admin UI yet.** `variant_axes` rows are editable only through SQL or the Supabase dashboard; `getVariantAxisOptions()` exists for the page that will list them. An undeclared axis works (as a `text` pill) and `/admin/products/groups` now flags it, so this is a convenience gap rather than a blocker.

### Variant groups — deferred by design

5. **Phase 3: group-owned shared content.** Move `description_ar`, `content_blocks`, `features` and `warranty_info` onto `product_groups` with a per-product override, so a correction is made once instead of once per variant. This is the remaining half of the effort saving and the single highest-value item left.
6. **E2E coverage for variants.** `e2e/stub-supabase.mjs` has no `product_groups`, so the switcher, the per-axis rows and the collapsed grid are covered by unit tests plus manual verification against the built HTML — not by Playwright.
7. **No two-axis group exists yet.** `buildAxisSelectors` is unit-tested against 2×2, sparse and 3-axis fixtures, but nothing in production exercises it. The first real one should be checked by hand.

### Admin UI — remaining after the phone pass (2026-11-27)

- **The dashboard is still hardcoded mock data.** `StatsCards`, `WeeklyReport`,
  `TransactionTable` and `TopProducts` render invented figures — `$350K`,
  `Apple iPhone 13`, `$64` transactions — in dollars, for an EGP shop. The
  2026-11-27 pass fixed how they lay out and deliberately left the numbers;
  wiring them to Supabase is a feature build, agreed as later work. `/admin`
  is the first screen the owner sees, so this is the highest-value item here.
- **`/admin/categories` and `/admin/customers` are one-line stubs** that the
  navigation links to as if they were finished.
- **Five nav destinations have no route**: `/admin/coupons`,
  `/admin/transactions`, `/admin/brands`, `/admin/roles`, `/admin/permissions`.
  They render as `قريباً` rather than as links; building any of them means
  flipping `ready: true` in `nav-items.ts`.
- **Non-functional controls still on screen, marked `قريباً`**: `إضافة طلب`
  and the orders export / import / print menu. The admin header's global
  search was deleted outright rather than marked — it had no handler on any
  viewport and each table carries its own working `DebouncedSearchInput`.
- **The orders page prints the same four counts twice on desktop** — the stats
  cards and the filter tabs. The cards are hidden below `sm` for that reason;
  whether desktop keeps both is an open call.
- **`/avatar.jpeg` is a stock photo of a stranger** used as the admin's avatar
  in the header.
- **The storefront still carries the `#4EA674` green**: `/account`,
  `/account/orders/[id]` and `PaymentInstructions`. The admin and the orders
  list are converted; those three are not.
- **No real-device testing.** Verification was Chromium with touch emulation,
  which proves layout, hit areas and gesture wiring, not iOS Safari scrolling,
  keyboard behaviour or font rendering.

### Security: the cost-price lock must be applied in order (2026-12-28)

The code side ships first; the two migrations follow it, one at a time:

1. Deploy the code that names `PUBLIC_PRODUCT_COLUMNS` everywhere. The code before it uses `select *`, which the migrations make fail, so applying them early turns every product page into a 404.
2. Apply `20261205090000_lock_product_cost_price.sql` (`anon`), then check `has_column_privilege('anon', 'public.products', 'buying_price', 'select')` is false and the storefront still renders.
3. Apply `20261228090000_lock_product_cost_price_authenticated.sql`, then save a product in the admin (edit form loads its cost, save succeeds) and check wishlist and checkout as a customer. Rollback is in the file's header.

`SUPABASE_SERVICE_ROLE_KEY` is set in Vercel for Production only; add it to Preview, or admin edit pages on preview deployments throw. Cost prices were publicly readable from launch until the lock is applied; that is business data, nothing to rotate. Remove this item once both migrations are applied.

### Catalogue data

9. **`SJ-58C(ST)` has one image and it is a photo of a Tornado 396L** (`tornado-…-rf-48t-st-…jpg`) on a Sharp 450L product. Now more visible, not less: that row is its group's primary, so it represents the group in listings and structured data.
10. **Spec values are inconsistent within groups.** `SJ-58C(BK)` records `السعة = "450"` while `(ST)` records `"450 لتر"`; `SJ-58C(SL)` and `SJ-PV63G-BK` have no colour or capacity spec at all. `groupSpecifications()` matches by exact string, so these fall out of their group and out of the buy-box chips.
10a. **Two Toshiba freezers contradict themselves on the page.** `GR-RU312WE-DMN(06)` and `(37H)` carry `specifications.اللون = "سيلفر"` — copied from their silver sibling — while their variant switcher correctly reads `رمادي غامق` / `رمادي فاتح`, which is also what their names say. So the spec table and the switcher state different colours on one product page. Surfaced by `members_axis_spec_mismatch` on `/admin/products/groups`; the fix is to make the spec rows match the variant values, and it needs the owner's confirmation rather than a guess.

### Pre-existing bugs found while building this

None of these were introduced by the variant work; they were found alongside it.

11. **`/compare` is permanently empty.** `src/app/(customer)/compare/page.tsx:16-17` selects `name` and `description`, neither of which is a `products` column. PostgREST 400s, the error is swallowed, and the page renders zero products every time. Its `searchParams` prop is also typed as a plain object but `await`ed.
12. **`/search` does not exist.** `SearchBar.tsx:74` pushes to `/search?q=…`, so both "عرض كل النتائج" and Enter-to-submit 404. There is no `src/app/search`.
13. **`useRealtimePrice` / `LivePrice` / `getProductPrice` are unreferenced.** The 30s price polling described above this section is not wired to any page; the PDP shows an ISR price up to an hour stale.
14. **`wishlist.ts:40` revalidates `/products/${productId}`** — wrong segment (`/product`) and wrong identifier (id, not slug). A no-op.
15. **Category listings render client-side.** `useSearchParams()` inside the Suspense boundary opts `ProductsClient` out of SSR, so `/[category]/[subcategory]` ships no product markup in its initial HTML. Variant discovery is unaffected (PDP switchers, brand grids and the sitemap all carry the links), but the listings themselves are invisible to a non-rendering crawler.
16. **Sitemap gaps.** No top-level `/[category]`, `/brand/[slug]`, `/offers`, `/featured`, `/best-sellers`, `/about-us` or `/contact`, and every entry uses `lastModified: new Date()` rather than `updated_at`.
17. **Canonical host is inconsistent.** Every SEO string hardcodes the apex `https://alharmaingroup.com` while `src/lib/site-url.ts:27` falls back to `https://www.alharmaingroup.com`. Pick one.
18. **`/[category]/[subcategory]` never 404s** for an unknown subcategory — it renders an empty, indexable, self-canonical page.
19. **`/compare` and `/wishlist` are crawlable, canonical-less and parameterised** (`?products=`), which is thin-content risk.
