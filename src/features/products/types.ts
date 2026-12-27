import { Database } from "@/shared/types/database.types";

type Tables = Database["public"]["Tables"];

export type Brand = Tables["brands"]["Row"];
export type Category = Tables["categories"]["Row"];
export type ProductImage = Tables["product_images"]["Row"];
export type ProductGroup = Tables["product_groups"]["Row"];

/**
 * Products hang off leaf categories (ميكروويف), whose parent is a top-level
 * category (أجهزة منزلية صغيرة). Catalog URLs are `/[category]/[subcategory]`,
 * so building a breadcrumb or a listing link needs the parent's slug too.
 * Only `getProductBySlug` embeds it; everywhere else it is absent.
 */
export type CategoryWithParent = Category & {
  parent?: Category | null;
};

/**
 * Every fetcher in `services/server/products.ts` selects the same shape:
 *   `*, brand:brands(*), category:categories(*), images:product_images(*)`
 * so the relations are full rows, not the narrowed picks this type used to
 * declare. Keeping them full here means the detail page can read `alt_text_ar`,
 * `category.name_ar` etc. without re-widening at each call site.
 *
 * The relations stay optional because a few queries omit them.
 */
type ProductRelations = {
  category?: CategoryWithParent | null;
  brand?: Brand | null;
  images?: ProductImage[] | null;
  group?: ProductGroup | null;
};

/**
 * A product as the storefront sees it. `buying_price` (the shop's cost) and
 * `fts` are not part of it: storefront reads select `PUBLIC_PRODUCT_COLUMNS`,
 * and `anon` cannot read the cost column at all (migration 20261205090000).
 */
export type Product = Omit<Tables["products"]["Row"], "buying_price" | "fts"> &
  ProductRelations;

/** The full row, for the admin only (product form, cost price). */
export type AdminProduct = Tables["products"]["Row"] & ProductRelations;

/**
 * The lean shape `getVariantSiblings` returns — enough to render a swatch, its
 * price and its availability, and nothing else.
 *
 * Siblings are fetched separately rather than embedded through the group,
 * because every variant page would otherwise carry a full copy of every other
 * variant's `content_blocks` and `description_ar`. A three-finish fridge would
 * ship its long-form copy three times to the browser.
 */
export type VariantSibling = Pick<
  Tables["products"]["Row"],
  | "id"
  | "slug"
  | "name_ar"
  | "sku"
  | "price"
  | "old_price"
  | "is_available"
  | "is_active"
  | "stock_quantity"
  | "group_id"
  | "is_group_primary"
  | "variant_values"
> & {
  images?: Pick<ProductImage, "image_url" | "is_primary" | "alt_text_ar">[] | null;
};
