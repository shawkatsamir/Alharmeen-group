-- Lock products.buying_price (the shop's cost price) away from logged-out readers.
--
-- Found 2026-12-05: anyone with the publishable key could read it with
-- GET /rest/v1/products?select=slug,buying_price, and every product page
-- printed it in its payload. The page side was fixed in code
-- (src/features/products/lib/public-product.ts); this closes the API side.
--
-- APPLY ONLY AFTER the code that selects PUBLIC_PRODUCT_COLUMNS is deployed.
-- Once anon loses the column, any `select *` by anon fails with
-- "permission denied for table products", and the code before that change
-- used `*` for every storefront read.
--
-- Why revoke-then-grant: a column-level REVOKE does nothing while the role
-- still holds table-wide SELECT. So the table grant goes, and every column
-- except buying_price is granted back. A column added later is NOT readable
-- by anon until a migration grants it; add it here and to
-- PUBLIC_PRODUCT_COLUMNS together (public-product.test.ts checks they agree).
--
-- `authenticated` keeps table-wide SELECT in this migration; the same lock for
-- signed-in users is 20261228090000, applied after this one is verified. The
-- admin reads the cost through the service role (features/admin/products/data.ts).
--
-- RLS is unchanged; this only narrows which columns anon may name.
-- Does not touch normalize_axis_value or normalize_place_name, so no REINDEX.

revoke select on table public.products from anon;

grant select (
  id, sku, name_ar, name_en, slug, category_id, brand_id, description_ar,
  description_en, price, old_price, stock_quantity, low_stock_threshold,
  is_available, is_active, is_featured, is_best_seller, is_special_offer,
  is_new, specifications, features, warranty_info, view_count, sales_count,
  meta_title_ar, meta_description_ar, created_at, updated_at, fts,
  sale_end_date, video_urls, content_blocks, group_id, variant_values,
  is_group_primary, delivery_tier
) on table public.products to anon;

-- search_products is SECURITY INVOKER and returned `select *`, which anon can
-- no longer run. It keeps its signature and return type (SETOF products), so
-- callers and generated types are unchanged; it now names every column and
-- returns NULL in place of the cost.
create or replace function public.search_products(search_term text, limit_count integer default 5)
returns setof public.products
language sql
stable
set search_path to 'public'
as $function$
  select
    id, sku, name_ar, name_en, slug, category_id, brand_id, description_ar,
    description_en, price, old_price, stock_quantity, low_stock_threshold,
    is_available, is_active, is_featured, is_best_seller, is_special_offer,
    is_new, specifications, features, warranty_info, view_count, sales_count,
    meta_title_ar, meta_description_ar, created_at, updated_at, fts,
    sale_end_date, video_urls, null::numeric as buying_price, content_blocks,
    group_id, variant_values, is_group_primary, delivery_tier
  from products
  where is_active = true
  and (
    -- 1. FTS search
    fts @@ websearch_to_tsquery('english', search_term)
    or
    fts @@ websearch_to_tsquery('arabic', search_term)
    or
    -- 2. Fuzzy fallback
    name_ar ilike '%' || search_term || '%'
    or
    name_en ilike '%' || search_term || '%'
  )
  order by
    ts_rank(fts, websearch_to_tsquery('english', search_term)) +
    ts_rank(fts, websearch_to_tsquery('arabic', search_term)) desc
  limit limit_count;
$function$;
