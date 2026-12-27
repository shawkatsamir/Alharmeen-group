-- Lock products.buying_price (the shop's cost price) away from signed-in users.
--
-- 20261205090000 closed the column to `anon`, but signup is open, so any
-- customer account (`authenticated`) could still read every cost with
-- GET /rest/v1/products?select=slug,buying_price. This applies the same lock
-- to `authenticated`.
--
-- APPLY ONLY AFTER:
--   1. the code that names PUBLIC_PRODUCT_COLUMNS everywhere is deployed
--      (wishlist, admin list, admin edit form), and
--   2. 20261205090000 is applied and verified.
-- The admin edit form reads the cost through the service role
-- (src/features/admin/products/data.ts, readCostPrice), so production must
-- have SUPABASE_SERVICE_ROLE_KEY set.
--
-- Same revoke-then-grant pattern and the same column list as 20261205090000:
-- a column REVOKE does nothing while the role holds table-wide SELECT. A
-- column added later is NOT readable by either role until a migration grants
-- it; add it to both grants and to PUBLIC_PRODUCT_COLUMNS together
-- (public-product.test.ts checks they agree).
--
-- Writes are unaffected: UPDATE/INSERT privileges are untouched, and every
-- admin write returns a narrow column list (CONTEXT_SELECT, `id`), never `*`.
-- search_products already returns NULL for the cost (20261205090000).
--
-- Rollback (restores the leak, use only if the admin breaks):
--   grant select on table public.products to authenticated;
--
-- RLS is unchanged; this only narrows which columns `authenticated` may name.
-- Does not touch normalize_axis_value or normalize_place_name, so no REINDEX.

revoke select on table public.products from authenticated;

grant select (
  id, sku, name_ar, name_en, slug, category_id, brand_id, description_ar,
  description_en, price, old_price, stock_quantity, low_stock_threshold,
  is_available, is_active, is_featured, is_best_seller, is_special_offer,
  is_new, specifications, features, warranty_info, view_count, sales_count,
  meta_title_ar, meta_description_ar, created_at, updated_at, fts,
  sale_end_date, video_urls, content_blocks, group_id, variant_values,
  is_group_primary, delivery_tier
) on table public.products to authenticated;
