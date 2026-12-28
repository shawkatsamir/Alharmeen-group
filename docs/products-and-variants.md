# Product authoring and variant groups

Rationale and history behind the product rules summarised in `CLAUDE.md`. Read this before changing the product form, product writes, or anything under variant groups.

## Admin product authoring (added 2026-08-19)

Full-page create and edit at `/admin/products/new` and `/admin/products/[id]/edit`, plus a content-image library at `/admin/products/media`. The old `UpdateProductModal` / `useUpdateProduct` / `update-product.ts` trio is gone — there is now exactly one write path for product details.

- **`src/features/admin/products/schema.ts` is the single source of truth** for what a product form can contain. `toProductRow()` maps it to columns; anything writing `products` from the admin should go through it.
- **`price` is the *effective* price; `old_price` is the pre-offer price.** All offer maths lives in `lib/pricing.ts` (`normalizeOfferPricing` / `toOfferFormValues`), which also owns `is_special_offer` — `getOffers()` selects on that flag alone, so it must move with `old_price`.
- `contentBlockSchema` is asserted assignable to the storefront's `ContentBlock` union via `CONTENT_BLOCKS_MATCH_RENDERER`. If the editor and `content-blocks.ts` drift, **`npm run typecheck` fails** instead of blocks silently vanishing at render time.
- Column traps encoded in `toProductRow`: `fts` is GENERATED (never send it), `buying_price` is checked `> 0` (empty → `null`, never `0`), `content_blocks` must be `null` not `[]`, `features` is `text[]`, `video_urls` is an object keyed `unboxing|features|troubleshooting`.
- **Specification keys are suggested per category** (`actions/spec-suggestions.ts`), not free text. `groupSpecifications()` matches keys by exact string, so one `السعه` instead of `السعة` drops the row out of its group and out of the buy-box chips, and makes two products incomparable.
- **Delete is a soft delete** (`is_active = false`) — `order_items.product_id` references `products`, so a hard delete would orphan order history. Archived products get their own tab.
- **Images upload browser-direct to Storage** (`lib/storage.ts`), because Server Actions cap the request body below a typical product photo. `product_images.storage_path` is now populated so deletes remove the file too.
- Every mutation calls `requireAdmin()` (`src/features/admin/lib/require-admin.ts`) and revalidates through `src/features/admin/products/lib/revalidate-product.ts`, which covers the category/subcategory listings and `/sitemap.xml` that the old action missed.
- **`FIELD_TABS` is `Record<keyof ProductFormValues, ProductFormTabId>` in `lib/form-tabs.ts`**, so a form field with no tab is a `npm run typecheck` failure (plus a runtime test against `emptyProductFormValues()` keys). In `onInvalid`, **always use the errors argument** react-hook-form passes in, never `formState.errors` from the render closure — see the 2026-11-20 history below.

Migration `20260819090000_admin_product_image_write_access` added the admin INSERT/UPDATE/DELETE policies on `product_images` and on `storage.objects` for the `products` bucket — **both were SELECT-only, so image writes were impossible**; the 93 existing rows were created through the dashboard, which bypasses RLS. It also added a `unique (product_id) where is_primary` index (3 products had two primaries, 21 had none).

### History: the cost price was public until 2026-12-28

`buying_price` was readable by anyone holding the publishable key (`GET /rest/v1/products?select=slug,buying_price`), and every storefront read used `*`, so each product page also printed it in its RSC payload, once per related card too. Found 2026-12-05, closed 2026-12-28 (PR #54):

- **Code first.** Storefront reads name `PUBLIC_PRODUCT_COLUMNS`, and `toPublicProduct` strips the cost from page props, search and wishlist. The wishlist embed and the admin list name columns. The admin edit form reads the cost with the service role (`readCostPrice`).
- **Then the database, one role at a time.** `20261205090000` (`anon`; `search_products` now returns NULL for the cost), then `20261228090000` (`authenticated`, because signup is open). A column REVOKE does nothing while the role holds table-wide SELECT, so both revoke the table grant and grant every other column back.
- **Order mattered:** the old code's `select *` would have failed under the new grants and 404'd every product page.
- Verified in production: all 68 sitemap URLs return 200 with no cost in the HTML; REST `select=buying_price` and `select=*` are refused for `anon`; search returns rows with a NULL cost. Cost prices were public from launch until then; that is business data, nothing to rotate.

## Product variant groups (added 2026-08-23)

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

### Phase 2 — any axis, not just colour (added 2026-08-25)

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

### History: adding a variant was impossible until 2026-11-20

Between phase 2 shipping and this fix, **no variant was ever added through the admin UI** — every grouped product in the catalogue predates 2026-08-23 and was grouped by the backfill migration. Five groups were created by hand in that window and not one reached two members. The cause was three defects stacked on one flow:

- **`FIELD_TABS` in `ProductForm` did not list `group_id` or `variant_values`.** `?duplicateFrom=<id>` deliberately blanks the axis value, so the form *opens* invalid with its only error on the المواصفات tab; with no entry in the map `findTabWithError` returned undefined, the form stayed on أساسي, and saving produced a generic toast and nothing else. The map is now `Record<keyof ProductFormValues, ProductFormTabId>` in `lib/form-tabs.ts` — **a missing field is a `npm run typecheck` failure**, plus a runtime test against `emptyProductFormValues()` keys.
- **`onInvalid` read `formState.errors` from the render closure**, not the errors react-hook-form passes in, so the *first* failed submit always saw `{}` and never switched tabs at all. Always use the argument.
- **`VariantGroupEditor` rendered no validation state**, while being the only place to fill that required value. It now takes `groupError` / `valuesError` / `valueErrors` and marks the field required.

Two consequences were cleaned up with it: `createGroupFromProduct` **deletes the group it just created when the assign fails** (since superseded by the RPC below) and `describeProductWriteError` now names `products_group_variant_norm_uniq` instead of the generic "هذه البيانات مستخدمة بالفعل", which sent the owner hunting through the SKU and slug — the two fields the duplicate form already blanks.

### Phase 3 — an axis is data, not code (added 2026-11-21)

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

### When NOT to group

Group only when the members share one spec sheet and differ in exactly the declared axes. The three Lagermania 90×60 cookers differ by `المجموعة` *and* `عائلة المنتج` *and* colour — different models, not variants, and they must stay separate products. (This is also why toshiba-lifestyle.com groups only its freezers.)

## Product page content: one fact, one place (added 2026-12-04)

The 2026-12-04 critique (23/40, `.impeccable/critique/2026-12-04T13-54-06Z__…`) found the same facts printed up to six times on one page: "450 لتر" in the H1, `features[0]`, a buy-box chip, the legacy description's intro, its own spec list and the spec table. Repetition adds no ranking. Google counts text once, and heavy repetition reads as stuffing. So each fact now has exactly one home:

| Fact | Home |
| --- | --- |
| Price, stock, the 4 key specs (`pickSpecHighlights`), warranty, payment, "وكيل معتمد", WhatsApp | buy box |
| Feature explanations (name + one paragraph) | "مميزات المنتج": `content_blocks` `feature_grid`, legacy HTML as fallback |
| Every spec | "المواصفات الفنية" table, minus `الضمان` when `warranty_info` is in the buy box |

- **Collapse, never remove.** Rows past the 12th spec and features past the 6th stay in the server HTML (CSS `hidden` / native `<details>`). Content hidden for layout in the initial HTML is indexed under mobile-first indexing. Until this change `ProductSpecs` *sliced* collapsed rows out of the render, so on a 25-spec microwave 13 rows never reached a crawler.
- **`features` (text[]) only renders when a product has no feature content at all.** It restated the title and the specs.
- **The "الضمان والشحن" panel was removed.** Its "شحن لكل المحافظات / توصيل سريع" line was untrue beyond `max_delivery_km`, and it printed "منتج X أصلي بضمان الوكيل" for any brand. "وكيل معتمد" now renders only for `isAuthorizedBrand()` (`features/products/constants/authorized-brands.ts`, PRODUCT.md's confirmed list, matched case-insensitively because live slugs mix `Midea` and `lg`). Add a brand there when its certificate is on hand.
- **WhatsApp** (`lib/product-whatsapp.ts`) uses `app_settings.contact_whatsapp_number`, falling back to the number on the contact page and footer while that setting is blank. Out of stock, it replaces "أضف للسلة" as the primary action.

### Product content contract (for scraped and converted products)

| Column | Content |
| --- | --- |
| `name_ar` | `<type> <brand> <key attrs> <colour> <MODEL>`, tatweel stripped |
| `specifications` | keys **only** from `actions/spec-suggestions.ts` for the category; values carry their unit (`"450 لتر"`, never `"450"`) |
| `content_blocks` | `[{ "type": "feature_grid", "items": [{ "title", "body" }] }]`, no block title (the section heading supplies it), no specs restated |
| `warranty_info` | one line |
| `features` | empty |
| `description_ar` | not written for new products. Left untouched on legacy rows |
| `meta_title_ar` / `meta_description_ar` | `سعر <name> في مصر` / ≤160 chars from capacity, warranty and the first features; never "أفضل" |

`scripts/legacy-description-to-features.mjs` drafts this shape from the legacy HTML into `scripts/.out/` (a review markdown file and an UPDATE script). It reads through the public API and writes nothing. Apply the SQL only after the review; it sets `content_blocks` where it is null, so rollback is `content_blocks = null`.

### Key specs, units and folding (added 2026-12-04, second pass)

The second critique (25/40) found that the four buy-box specs picked weak facts ("النوع" restating the title, "بلد المنشأ") and missed decisive ones. The microwave's "القدرة الكهربائية - ميكروويف" failed an exact-key match, and no fridge showed its size. The spec table also cut at 12 rows, which on a fridge fell between depth and height.

- **`pickSpecHighlights` picks by concept, not from a flat key list** (`HIGHLIGHT_CONCEPTS` in `lib/specifications.ts`): capacity → power/speed → how it works (cooling, loading, grill power, motor) → energy class → extras. The first key a product has wins each slot. A composed **"الأبعاد (عرض × عمق × ارتفاع)"** always takes the last slot when width, depth and height exist (product size, never packaging). "النوع", "بلد المنشأ", "الضمان", colour and model are in no concept on purpose. Admin's "key spec" badge uses `isHighlightKey()`.
- **Values are made readable at render time, never in the database.** Bare numbers get their unit by key ("450" → "450 لتر", weight → كجم, size → مم, power → وات). Capacity's unit comes from the category (`washing-machines` → كجم, `dish-washers` → فرد, otherwise لتر), so callers pass `{ categorySlug }`. A unit written into a key moves to the value. `-` placeholders are dropped. `أبعاد … (العرض × العمق × الارتفاع)` = `595*695*1724 مم` is split into one row per axis, and the English `dimensions`/`weight` objects become Arabic rows.
- **"الأبعاد والوزن" reads width → depth → height (→ length), then net and gross weight**, with the product's own size before packaging (`الإجمالية`/`الصندوق`).
- **The spec table folds by whole groups** (`visibleSpecGroupIds`): groups show in order until the next would pass 12 rows, the size group always shows, and nothing folds when fewer than 3 rows would hide. Every row stays in the server HTML.
- **RTL check:** in a right-to-left paragraph a run like `595 × 695 × 1724 مم` displays with 595 at the reading start, so it lines up with a label written "عرض × عمق × ارتفاع". Verified in the rendered page.
- Still data, not code: label leaks ("مستوى كفاءة الطاقة الوصف"), plural "الألوان" for one colour, the model code first in a Midea title.
