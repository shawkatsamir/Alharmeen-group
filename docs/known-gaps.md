# Known gaps and follow-ups

Open work, recorded so it is not rediscovered from scratch. Ordered roughly by value within each section. Remove an item when it is fixed.

## Delivery and checkout (found 2026-09-23)

- **Guest checkout is broken and deliberately disabled.** No guest order has been written since 2026-02-14: `orders` has only an `authenticated` INSERT policy (`user_id = auth.uid()`) and no anon SELECT, so /order-success cannot show a guest their order either. Restoring it needs a guest access path for the success page (`orders.tracking_token` already exists and is unused by the app) and dropping the `user_id` requirement in `place_order`.
- **Real road distance.** Straight line × `delivery_road_factor` is still a guess. Calibrate the factor against a few known trips first; if it is still off, store an OSRM/Distance-Matrix road distance per locality (once per origin change, never per request) and drop the factor.
- **8 legacy orders have no items** (ORD-1017…1026, all 2026-02-03, the owner's own test orders from before `place_order`). Left in place; delete only with the owner's say-so.

## Variant groups — remaining admin gaps

The 2026-08-25 phase-2 work closed the original list (group panel, groups index, per-axis selectors, health view, rename / set-primary / remove actions). What is left:

1. **No way to move a product between groups or merge two groups.** `removeFromGroup` detaches a product but leaves the group behind; `deleteEmptyGroup` (2026-11-20, on `/admin/products/groups`) removes the residue, and it refuses a group that still has a member because `group_id` is `on delete set null` and a cascade would leave products carrying `variant_values` for a group that no longer exists. *Renaming* an axis is fixed (`rename_variant_axis`, 2026-11-21); moving and merging are not.
2. **The group `<select>` still appears on every product's form**, including the majority that will never be variants. It is now secondary — the panel above it is the creation path — but it remains noise and still invites mis-grouping.
3. **`deriveGroupName` keeps the varying word** ("… 450 لتر أسود"), deliberately: guessing which token is the axis value is the same class of heuristic that mis-grouped `RF-31FTV`. It only seeds an editable field now, so this is cosmetic.
4. **Axis/spec disagreement is reported, not prevented.** `product_group_health` counts it per group (2026-11-21) and `create_variant_group` / `set_variant_value` write both sides together, but a direct `products` UPDATE can still split them. Two live rows are in that state — see Catalogue data.
5. **The axis registry has no admin UI yet.** `variant_axes` rows are editable only through SQL or the Supabase dashboard; `getVariantAxisOptions()` exists for the page that will list them. An undeclared axis works (as a `text` pill) and `/admin/products/groups` now flags it, so this is a convenience gap rather than a blocker.

## Variant groups — deferred by design

- **Group-owned shared content.** Move `description_ar`, `content_blocks`, `features` and `warranty_info` onto `product_groups` with a per-product override, so a correction is made once instead of once per variant. This is the remaining half of the effort saving and the single highest-value item left.
- **E2E coverage for variants.** `e2e/stub-supabase.mjs` has no `product_groups`, so the switcher, the per-axis rows and the collapsed grid are covered by unit tests plus manual verification against the built HTML — not by Playwright.
- **No two-axis group exists yet.** `buildAxisSelectors` is unit-tested against 2×2, sparse and 3-axis fixtures, but nothing in production exercises it. The first real one should be checked by hand.

## Admin UI — remaining after the phone pass (2026-11-27)

- **The dashboard is still hardcoded mock data.** `StatsCards`, `WeeklyReport`, `TransactionTable` and `TopProducts` render invented figures — `$350K`, `Apple iPhone 13`, `$64` transactions — in dollars, for an EGP shop. The 2026-11-27 pass fixed how they lay out and deliberately left the numbers; wiring them to Supabase is a feature build, agreed as later work. `/admin` is the first screen the owner sees, so this is the highest-value item here.
- **`/admin/orders` and `/admin/dashboard` have no page-level auth guard.** Both are client components and rely on RLS alone.
- **`/admin/categories` and `/admin/customers` are one-line stubs** that the navigation links to as if they were finished.
- **Five nav destinations have no route**: `/admin/coupons`, `/admin/transactions`, `/admin/brands`, `/admin/roles`, `/admin/permissions`. They render as `قريباً` rather than as links; building any of them means flipping `ready: true` in `nav-items.ts`.
- **Non-functional controls still on screen, marked `قريباً`**: `إضافة طلب` and the orders export / import / print menu. The admin header's global search was deleted outright rather than marked — it had no handler on any viewport and each table carries its own working `DebouncedSearchInput`.
- **The orders page prints the same four counts twice on desktop** — the stats cards and the filter tabs. The cards are hidden below `sm` for that reason; whether desktop keeps both is an open call.
- **`/avatar.jpeg` is a stock photo of a stranger** used as the admin's avatar in the header.
- **The storefront still carries the `#4EA674` green**: `/account`, `/account/orders/[id]` and `PaymentInstructions`. The admin and the orders list are converted; those three are not.
- **No real-device testing.** Verification was Chromium with touch emulation, which proves layout, hit areas and gesture wiring, not iOS Safari scrolling, keyboard behaviour or font rendering.

## Catalogue data

These need the owner's confirmation rather than a guess.

- **`SJ-58C(ST)` has one image and it is a photo of a Tornado 396L** (`tornado-…-rf-48t-st-…jpg`) on a Sharp 450L product. Now more visible, not less: that row is its group's primary, so it represents the group in listings and structured data.
- **Spec values are inconsistent within groups.** `SJ-58C(BK)` records `السعة = "450"` while `(ST)` records `"450 لتر"`; `SJ-58C(SL)` and `SJ-PV63G-BK` have no colour or capacity spec at all. `groupSpecifications()` matches by exact string, so these fall out of their group and out of the buy-box chips.
- **Two Toshiba freezers contradict themselves on the page.** `GR-RU312WE-DMN(06)` and `(37H)` carry `specifications.اللون = "سيلفر"` — copied from their silver sibling — while their variant switcher correctly reads `رمادي غامق` / `رمادي فاتح`, which is also what their names say. So the spec table and the switcher state different colours on one product page. Surfaced by `members_axis_spec_mismatch` on `/admin/products/groups`; the fix is to make the spec rows match the variant values.

- **Legacy descriptions converted 2026-12-05:** 27 of 29 products now render a `feature_grid` from `content_blocks`. Each row was verified byte-for-byte against the reviewed draft by checksum. `description_ar` is untouched, and `scripts/.out/legacy-feature-blocks.rollback.sql` clears exactly those 27 rows. **Two products still need converting by hand:** `RF-48T-ST` (no parseable features) and `SJ-48C-BK` (the draft had titles ending in ":-" with their explanations missing). The vacuum `TVC-2000B` draft restates three specs (power, suction, cord) as features; trim them in the admin when convenient.
- **Midea↔Toshiba brand labelling is an owner decision** (critique F1). The Midea dishwasher is linked to the Toshiba brand, so "توشيبا" sits above a title saying "ميديا". Not a false claim (Midea Group runs Toshiba Lifestyle in Egypt), but confusing.
- **Spec label and unit leaks** (critique F20, F21, F43): `السعة = "450"` without a unit, a row labelled "مستوى كفاءة الطاقة الوصف", and `الألوان` for a single colour. Fix in data during the conversion, not in code.

- **Size axes look swapped in data** (critique 2026-12-05): the Midea dishwasher's composed size reads "عرض 845" (845 is its height), and both Tornado TMD-36GE microwaves read width 395 / depth 513, against 513 wide everywhere else. The buy box now headlines these numbers, so check them against the manufacturer sheets.
- **The Tornado TMD-36GE stainless/black pair is not a variant group**, so each page lists its colour in the spec table and offers no swatch to the other.
- **Two products are almost empty**: `sj-pv63g-bk` and `rf-58t-bk` have no specs, description or warranty.
- **`RF-48T-ST` stores English values** ("Stainless", "Egypt", "No Frost") and a stored meta description saying "بأفضل سعر", which PRODUCT.md disallows.

## Environment

- **`SUPABASE_SERVICE_ROLE_KEY` is set in Vercel for Production only.** The admin edit form reads the cost price through the service role and throws without it, so on Preview deployments (and locally, where `.env.local` leaves it unset) `/admin/products/[id]/edit` shows an error. Add it to Preview.
- **Vercel functions run in `iad1` (US East) while Supabase is in `eu-central-1`.** Every server-side read crosses the Atlantic; `fra1` would cut each round trip.

## Pre-existing bugs

Found alongside the variant work, not introduced by it.

- **`/compare` is permanently empty.** `src/app/(customer)/compare/page.tsx:16-17` selects `name` and `description`, neither of which is a `products` column. PostgREST 400s, the error is swallowed, and the page renders zero products every time. Its `searchParams` prop is also typed as a plain object but `await`ed.
- **`/search` does not exist.** `SearchBar.tsx:74` pushes to `/search?q=…`, so both "عرض كل النتائج" and Enter-to-submit 404. There is no `src/app/search`.
- **`useRealtimePrice` / `LivePrice` / `getProductPrice` are unreferenced.** The intended 30s client-side price polling is not wired to any page; the PDP shows an ISR price up to an hour stale.
- **`wishlist.ts:40` revalidates `/products/${productId}`** — wrong segment (`/product`) and wrong identifier (id, not slug). A no-op.
- **Category listings render client-side.** `useSearchParams()` inside the Suspense boundary opts `ProductsClient` out of SSR, so `/[category]/[subcategory]` ships no product markup in its initial HTML. Variant discovery is unaffected (PDP switchers, brand grids and the sitemap all carry the links), but the listings themselves are invisible to a non-rendering crawler.
- **Sitemap gaps.** No top-level `/[category]`, `/brand/[slug]`, `/offers`, `/featured`, `/best-sellers`, `/about-us` or `/contact`, and every entry uses `lastModified: new Date()` rather than `updated_at`.
- **Canonical host is inconsistent.** Every SEO string hardcodes the apex `https://alharmaingroup.com` while `src/lib/site-url.ts:27` falls back to `https://www.alharmaingroup.com`. Pick one.
- **`/[category]/[subcategory]` never 404s** for an unknown subcategory — it renders an empty, indexable, self-canonical page.
- **`/compare` and `/wishlist` are crawlable, canonical-less and parameterised** (`?products=`), which is thin-content risk.
