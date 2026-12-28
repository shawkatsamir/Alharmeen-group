/**
 * Brands الحرمين جروب is confirmed to be an authorized dealer for.
 *
 * Source: PRODUCT.md, "Authorized brands". The catalogue also carries Sharp and
 * Tornado (made in Egypt by Elaraby) and Toshiba (run by Midea Group in Egypt),
 * but whether the authorization covers them is unconfirmed, so they are NOT
 * listed. The product page prints "وكيل معتمد" only for a brand in this list.
 * Add a brand here when its dealer certificate is on hand, not before.
 *
 * Matched case-insensitively against `brands.slug`, because the live slugs are
 * not consistently cased (`Midea` next to `lg`).
 *
 * Import-free on purpose, like the other registries: it is a unit-test target.
 */
export const AUTHORIZED_BRAND_SLUGS = ["elaraby", "fresh", "lg", "midea"] as const;

const AUTHORIZED = new Set<string>(AUTHORIZED_BRAND_SLUGS);

export function isAuthorizedBrand(slug: string | null | undefined): boolean {
  if (!slug) return false;
  return AUTHORIZED.has(slug.trim().toLowerCase());
}
