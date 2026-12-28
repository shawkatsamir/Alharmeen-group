import Link from "next/link";
import { axisSpecKeys, type AxisRegistry } from "../constants/variant-axes";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/shared/components/ui/Breadcrumb";
import { ProductVideos, VideoUrls } from "./ProductVideos";
import { ProductGallery } from "./detail/ProductGallery";
import { ProductBuyBox } from "./detail/ProductBuyBox";
import { ProductSection } from "./detail/ProductSection";
import { ProductSpecs } from "./detail/ProductSpecs";
import { RichContent } from "./detail/RichContent";
import {
  ProductHighlights,
  normalizeFeatures,
} from "./detail/ProductHighlights";
import { groupSpecifications } from "../lib/specifications";
import { hasProductVideos } from "../lib/videos";
import { hasContentBlocks } from "../lib/content-blocks";
import { hasRichContent } from "../lib/rich-content";
import type { Product, VariantSibling } from "../types";

interface ProductDetailProps {
  product: Product;
  related?: Product[];
  relatedSlot?: React.ReactNode;
  /** Active variants of this product's group, this one included. */
  siblings?: VariantSibling[];
  /** Resolved axis registry, so a newly declared axis renders by its kind. */
  axisRegistry?: AxisRegistry;
  /** Prefilled wa.me link for this product, built on the server. */
  whatsappHref: string;
}

/** Spec keys the buy box already states, so the table does not repeat them. */
const WARRANTY_SPEC_KEYS = new Set(["الضمان", "warranty"]);
const MODEL_SPEC_KEYS = new Set(["موديل المنتج", "model"]);

const sameCode = (a: string, b: string) =>
  a.replace(/\s+/g, "").toLowerCase() === b.replace(/\s+/g, "").toLowerCase();

/**
 * One universal layout for every product, regardless of brand or category.
 *
 * One fact, one place. The buy box holds what decides the sale (price, stock,
 * the four key specs, warranty, payment, WhatsApp). Below it come, at most:
 *
 *   مميزات المنتج     the feature explanations (content blocks, or legacy HTML)
 *   المواصفات الفنية   every spec, once
 *   فيديو المنتج       when there is one
 *
 * The old "أبرز المميزات" checklist (`features`) restated the title and the
 * specs, so it only renders for a product that has no feature content at all.
 * The old "الضمان والشحن" panel is gone: the warranty moved into the buy box
 * and its generic delivery and authorization claims were not all true.
 *
 * Every section is conditional. When the data is absent the section is not
 * rendered, so the page reflows with no gap and no dangling heading.
 */
export function ProductDetail({
  product,
  relatedSlot,
  siblings = [],
  axisRegistry,
  whatsappHref,
}: ProductDetailProps) {
  const features = normalizeFeatures(product.features);
  const hasBlocks = hasContentBlocks(product.content_blocks);
  const showOverview = hasBlocks || hasRichContent(product.description_ar);
  // The checklist is a fallback for products with nothing richer, not a
  // second copy of the same facts.
  const showHighlights = !showOverview && features.length > 0;

  /*
   * Facts the buy box already states, so the table does not repeat them: the
   * warranty (its own row), the model when it equals the SKU line, and the
   * variant axes (the swatch row names them, e.g. "اختر اللون: أسود"), the
   * latter only when the swatch row actually renders.
   */
  const warrantyInBuyBox = Boolean(product.warranty_info?.trim());
  const sku = product.sku?.trim() ?? "";
  const axisKeys = new Set(
    siblings.length >= 2
      ? (product.group?.axes ?? []).flatMap((axis) => axisSpecKeys(axis, axisRegistry))
      : [],
  );
  const statedElsewhere = (key: string, value: string) =>
    (warrantyInBuyBox && WARRANTY_SPEC_KEYS.has(key)) ||
    (Boolean(sku) && MODEL_SPEC_KEYS.has(key) && sameCode(value, sku)) ||
    axisKeys.has(key);

  const specGroups = groupSpecifications(product.specifications, {
    categorySlug: product.category?.slug,
  })
    .map((group) => ({
      ...group,
      entries: group.entries.filter((entry) => !statedElsewhere(entry.key, entry.value)),
    }))
    .filter((group) => group.entries.length > 0);
  const showSpecs = specGroups.length > 0;

  const videos = product.video_urls as unknown as VideoUrls | null;
  // `video_urls` defaults to the truthy `{}`, so emptiness has to be checked by
  // inspecting the values — see lib/videos.ts.
  const showVideos = hasProductVideos(product.video_urls);

  // Products hang off leaf categories, and catalog URLs are two-level, so a
  // link is only built when the parent came back with the query.
  const subcategory = product.category;
  const parentCategory = subcategory?.parent;
  const subcategoryHref =
    parentCategory?.slug && subcategory?.slug
      ? `/${parentCategory.slug}/${subcategory.slug}`
      : null;

  return (
    <div className="min-h-screen bg-surface pb-32 lg:pb-12">
      <div className="container mx-auto px-4 py-6">
        <Breadcrumb className="mb-6">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href="/">الرئيسية</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            {parentCategory?.slug && (
              <>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link href={`/${parentCategory.slug}`}>
                      {parentCategory.name_ar}
                    </Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
              </>
            )}
            {subcategoryHref && subcategory && (
              <>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link href={subcategoryHref}>{subcategory.name_ar}</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
              </>
            )}
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="line-clamp-1">
                {product.name_ar.trim()}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <div className="mb-8 grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-start">
          {/* The gallery is the shorter column, so it is the one that sticks
              while the taller buy box scrolls past it. */}
          <div className="lg:sticky lg:top-[calc(var(--header-h)+1rem)]">
            <ProductGallery
              images={product.images ?? []}
              productName={product.name_ar.trim()}
            />
          </div>
          <ProductBuyBox
            product={product}
            siblings={siblings}
            axisRegistry={axisRegistry}
            whatsappHref={whatsappHref}
            excludeHighlightKeys={[...axisKeys]}
          />
        </div>

        <div className="space-y-6">
          {showHighlights && (
            <ProductSection id="highlights" title="مميزات المنتج">
              <ProductHighlights features={features} />
            </ProductSection>
          )}

          {showOverview && (
            <ProductSection
              id="overview"
              title={hasBlocks ? "مميزات المنتج" : "نظرة عامة على المنتج"}
            >
              <RichContent
                blocks={product.content_blocks}
                legacyHtml={product.description_ar}
              />
            </ProductSection>
          )}

          {showSpecs && (
            <ProductSection id="specs" title="المواصفات الفنية">
              <ProductSpecs groups={specGroups} />
            </ProductSection>
          )}

          {showVideos && (
            <ProductSection id="videos" title="فيديو المنتج">
              <ProductVideos videos={videos as VideoUrls} />
            </ProductSection>
          )}

          {relatedSlot}
        </div>
      </div>
    </div>
  );
}
