/**
 * Columns a storefront read must never hand to the page.
 *
 * Storefront fetchers select `*`, and every product they return is serialised
 * into the page: as props of client components (the buy box, product cards)
 * and in the RSC payload. So `buying_price`, the shop's cost price, was
 * printed in the public HTML of every product page (found 2026-12-05,
 * critique F1), once per related card too. `fts` is the generated search
 * vector: no secret, just kilobytes of noise per product.
 *
 * Stripping here fixes the page. It does not stop a direct REST read of the
 * column; migrations 20261205090000 (anon) and 20261228090000 (authenticated)
 * close that in the database.
 *
 * Import-free so it unit-tests with no mocks.
 */
export const PRIVATE_PRODUCT_COLUMNS = ["buying_price", "fts"] as const;

/**
 * Every `products` column a storefront read may request, comma-joined for a
 * PostgREST select. Storefront reads must name these instead of `*`:
 * migration 20261205090000 revokes `anon`'s table-wide SELECT and grants
 * these columns (plus `fts`, which `search_products` filters on) back, so a
 * logged-out `select *` now fails with "permission denied".
 *
 * A new column the storefront needs has to be added here AND granted to
 * `anon` in a migration; `public-product.test.ts` fails if this list and the
 * latest grant drift apart.
 */
export const PUBLIC_PRODUCT_COLUMNS =
  "id, sku, name_ar, name_en, slug, category_id, brand_id, description_ar, description_en, price, old_price, stock_quantity, low_stock_threshold, is_available, is_active, is_featured, is_best_seller, is_special_offer, is_new, specifications, features, warranty_info, view_count, sales_count, meta_title_ar, meta_description_ar, created_at, updated_at, sale_end_date, video_urls, content_blocks, group_id, variant_values, is_group_primary, delivery_tier" as const;

export function toPublicProduct<T extends object>(row: T): T {
  const copy = { ...row } as Record<string, unknown>;
  for (const column of PRIVATE_PRODUCT_COLUMNS) delete copy[column];
  return copy as T;
}

export function toPublicProducts<T extends object>(rows: readonly T[] | null | undefined): T[] {
  return (rows ?? []).map(toPublicProduct);
}
