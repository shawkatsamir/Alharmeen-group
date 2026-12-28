"use client";

import { useEffect, useRef, useState } from "react";
import type { AxisRegistry } from "../../constants/variant-axes";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useCartStore } from "@/stores/cartStore";
import { Button } from "@/shared/components/ui/Button";
import { Badge } from "@/shared/components/ui/Badge";
import { Separator } from "@/shared/components/ui/Separator";
import WishlistButton from "@/features/wishlist/components/WishlistButton";
import CompareToggle from "../CompareToggle";
import { CountdownTimer } from "../CountdownTimer";
import { ShareButton } from "./ShareButton";
import { VariantSelector } from "./VariantSelector";
import {
  BadgeCheck,
  Banknote,
  Check,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  X,
} from "lucide-react";
import type { Product, VariantSibling } from "../../types";
import {
  DIMENSIONS_HIGHLIGHT_KEY,
  pickSpecHighlights,
} from "../../lib/specifications";
import { lowStockLabel } from "../../lib/stock-copy";
import { isAuthorizedBrand } from "../../constants/authorized-brands";
import { cn, formatCurrency } from "@/lib/utils";
import { DeliveryEstimate } from "@/features/checkout/components/DeliveryEstimate";

/**
 * Below this a discount is not shouted. A 2% saving under a red badge and a
 * red "خصم 2%" line is flash-sale noise (DESIGN.md); the struck-through old
 * price alone states it honestly.
 */
const MIN_BADGED_DISCOUNT_PERCENT = 5;

interface ProductBuyBoxProps {
  product: Product;
  /**
   * Other active variants of this product's group, this one included. Empty
   * when the product has no siblings, which is the common case.
   */
  siblings?: VariantSibling[];
  /** Resolved axis registry; omitted falls back to the built-in defaults. */
  axisRegistry?: AxisRegistry;
  /** Prefilled wa.me link for this product, built on the server. */
  whatsappHref: string;
  /** Spec keys the swatch row already names (variant axes and aliases). */
  excludeHighlightKeys?: string[];
}

/**
 * Everything needed to decide sits here, once: price, stock, the few specs
 * that matter, warranty, how to pay and who to talk to. The sections below the
 * fold are reference material, so nothing in this box is repeated there.
 */
export function ProductBuyBox({
  product,
  siblings = [],
  axisRegistry,
  whatsappHref,
  excludeHighlightKeys = [],
}: ProductBuyBoxProps) {
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const cartItem = useCartStore((s) => s.items.find((i) => i.id === product.id));
  const quantity = cartItem?.quantity ?? 0;

  // Cart quantity comes from a persisted zustand store, so it can't be trusted
  // until after hydration. Deferred rather than set synchronously in the effect
  // body, matching ProductCard.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(timer);
  }, []);

  /*
   * The sticky bar shows only while the in-box actions are off screen. Before,
   * the phone showed both at once, and the desktop had no buy action at all
   * once the reader scrolled into the specs.
   */
  const actionsRef = useRef<HTMLDivElement>(null);
  const [actionsVisible, setActionsVisible] = useState(true);
  useEffect(() => {
    const node = actionsRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) =>
      setActionsVisible(entry.isIntersecting),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const inStock = product.is_available && product.stock_quantity > 0;
  const hasDiscount = Boolean(
    product.old_price && product.old_price > product.price,
  );
  const saving = hasDiscount ? product.old_price! - product.price : 0;
  const discountPercentage = hasDiscount
    ? Math.round((saving / product.old_price!) * 100)
    : 0;
  const showSavingBadge = discountPercentage >= MIN_BADGED_DISCOUNT_PERCENT;
  const hasTimedOffer =
    hasDiscount &&
    product.sale_end_date &&
    new Date(product.sale_end_date) > new Date();

  const highlights = pickSpecHighlights(product.specifications, 4, {
    categorySlug: product.category?.slug,
    excludeKeys: excludeHighlightKeys,
  });
  const warranty = product.warranty_info?.trim();
  const brandName = product.brand?.name_ar?.trim();
  const authorized = isAuthorizedBrand(product.brand?.slug);

  const primaryImage =
    product.images?.find((i) => i.is_primary)?.image_url ??
    product.images?.[0]?.image_url ??
    "/placeholder.svg";

  const handleAdd = () => {
    addItem({
      id: product.id,
      name: product.name_ar,
      price: product.price,
      image: primaryImage,
      slug: product.slug,
      brand: product.brand?.name_ar || "",
    });
    toast.success("تمت إضافة المنتج إلى السلة", {
      action: { label: "عرض السلة", onClick: () => router.push("/cart") },
    });
  };

  const handleQuantity = (next: number) => {
    if (next <= 0) {
      removeItem(product.id);
      return;
    }
    if (next > product.stock_quantity) {
      toast.error("عفواً، الكمية المطلوبة غير متوفرة");
      return;
    }
    updateQuantity(product.id, next);
  };

  const whatsappLabel = inStock ? "اسأل على واتساب" : "اسأل عن توفره على واتساب";

  const stepper = (compact: boolean) => (
    <div
      className={cn(
        "flex items-center justify-between rounded-md border border-border",
        compact ? "h-11 gap-1 px-0.5" : "h-12 w-full px-1 sm:w-40",
      )}
    >
      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        aria-label="إنقاص الكمية"
        onClick={() => handleQuantity(quantity - 1)}
      >
        <Minus />
      </Button>
      <span className="min-w-6 text-center text-lg font-semibold tabular-nums">
        {quantity}
      </span>
      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        aria-label="زيادة الكمية"
        disabled={quantity >= product.stock_quantity}
        onClick={() => handleQuantity(quantity + 1)}
      >
        <Plus />
      </Button>
    </div>
  );

  return (
    <>
      <div className="rounded-xl border border-border bg-surface-raised p-6 lg:p-8">
        <h1 className="text-xl leading-snug font-bold text-balance text-foreground sm:text-2xl">
          {product.name_ar.trim()}
        </h1>

        {/* Brand and code as one meta line under the title, not a kicker
            above it (DESIGN.md: no eyebrow over a heading). */}
        {((brandName && product.brand?.slug) || product.sku) && (
          <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            {brandName && product.brand?.slug && (
              <Link
                href={`/brand/${product.brand.slug}`}
                className="font-medium text-primary hover:underline"
              >
                {brandName}
              </Link>
            )}
            {brandName && product.brand?.slug && product.sku && (
              <span aria-hidden="true">·</span>
            )}
            {product.sku && (
              <span>
                كود المنتج: <span className="font-medium">{product.sku}</span>
              </span>
            )}
          </p>
        )}

        <VariantSelector
          axes={product.group?.axes ?? []}
          siblings={siblings}
          registry={axisRegistry}
          activeId={product.id}
        />

        <Separator className="my-5" />

        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-3xl font-bold text-primary tabular-nums">
            {formatCurrency(product.price)}
          </span>
          {hasDiscount && (
            <span className="text-lg text-muted-foreground tabular-nums line-through">
              {formatCurrency(product.old_price!)}
            </span>
          )}
          {showSavingBadge && (
            <Badge variant="sale">وفر {formatCurrency(saving)}</Badge>
          )}
        </div>

        {hasTimedOffer && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-sale-soft p-3">
            <span className="text-sm font-medium text-sale">ينتهي العرض خلال</span>
            <CountdownTimer endDate={product.sale_end_date!} />
          </div>
        )}

        {/* Delivery cost belongs next to the price, not four steps into
            checkout — for a far village it can be a real fraction of a small
            appliance's cost. Client component so this ISR page stays static. */}
        <div className="mt-4">
          <DeliveryEstimate productId={product.id} price={product.price} />
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
          {inStock ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-sm font-medium text-foreground">
              <Check className="size-4 text-success" />
              متوفر في المخزون
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm font-medium text-secondary-foreground">
              <X className="size-4" />
              غير متوفر حالياً
            </span>
          )}
          {inStock && product.stock_quantity <= product.low_stock_threshold && (
            <span className="text-sm font-medium text-sale">
              {lowStockLabel(product.stock_quantity)}
            </span>
          )}
        </div>

        {/* The specs a shopper compares on, chosen by concept (capacity,
            power, how it works, size). Rules sit on whole rows so the hairline
            runs unbroken across both columns. */}
        {highlights.length > 0 && (
          <dl className="mt-4 grid grid-cols-2">
            {highlights.map((spec, i) => {
              // The size is too long for half a phone's width, so it always
              // takes a full row; a lone last item does too.
              const spans =
                spec.key === DIMENSIONS_HIGHLIGHT_KEY ||
                (highlights.length % 2 === 1 && i === highlights.length - 1);
              return (
                <div
                  key={spec.key}
                  className={cn(
                    "min-w-0 border-t border-border py-2.5",
                    spans ? "col-span-2" : i % 2 === 0 ? "pe-4" : "ps-4",
                  )}
                >
                  <dt className="text-xs text-muted-foreground">{spec.label}</dt>
                  <dd
                    className="mt-0.5 truncate text-sm font-semibold tabular-nums"
                    title={spec.value}
                  >
                    {spec.value}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}

        <Separator className="my-5" />

        <div ref={actionsRef} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          {inStock ? (
            <>
              {mounted && quantity > 0 ? (
                stepper(false)
              ) : (
                <Button
                  size="lg"
                  className="h-12 w-full sm:w-auto sm:min-w-48"
                  onClick={handleAdd}
                >
                  <ShoppingCart className="size-5" />
                  أضف للسلة
                </Button>
              )}
              <Button asChild size="lg" variant="outline" className="h-12 w-full sm:w-auto">
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="size-5" />
                  {whatsappLabel}
                </a>
              </Button>
            </>
          ) : (
            // Out of stock is a conversation, not a dead end.
            <Button asChild size="lg" className="h-12 w-full sm:w-auto">
              <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="size-5" />
                {whatsappLabel}
              </a>
            </Button>
          )}
        </div>

        {/* 44px touch targets; the shared buttons default to 36px for cards. */}
        <div className="mt-3 flex items-center gap-2">
          <CompareToggle productId={product.id} showLabel className="h-11 px-4" />
          <div className="flex items-center gap-2 [&_[data-slot=button]]:size-11">
            <WishlistButton productId={product.id} />
            <ShareButton title={product.name_ar.trim()} />
          </div>
        </div>

        {/* What stands behind the price. Warranty comes from the product;
            "وكيل معتمد" only for brands whose authorization is confirmed. */}
        <ul className="mt-5 divide-y divide-border border-t border-border text-sm">
          {warranty && (
            <AssuranceRow icon={ShieldCheck} label="الضمان">
              {warranty}
            </AssuranceRow>
          )}
          {authorized && brandName && (
            <AssuranceRow icon={BadgeCheck} label="وكيل معتمد">
              منتج {brandName} أصلي
            </AssuranceRow>
          )}
          <AssuranceRow icon={Banknote} label="الدفع">
            عند الاستلام، أو فودافون كاش، أو إنستاباي، أو تحويل بنكي
          </AssuranceRow>
        </ul>
      </div>

      {/*
       * Sticky buy bar, every breakpoint. Shown only while the in-box actions
       * are off screen. Sits above MobileBottomNav (h-16) below lg.
       */}
      <div
        inert={actionsVisible}
        className={cn(
          "fixed inset-x-0 bottom-16 z-40 border-t border-border bg-surface-raised/95 shadow-[0_-4px_16px_-8px_rgb(0_0_0/0.2)] backdrop-blur lg:bottom-0",
          "motion-safe:transition-[opacity,transform] motion-safe:duration-200 motion-safe:ease-out",
          actionsVisible
            ? "pointer-events-none translate-y-2 opacity-0"
            : "translate-y-0 opacity-100",
        )}
      >
        <div className="container mx-auto flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-muted-foreground">
              {product.name_ar.trim()}
            </p>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-lg font-bold text-primary tabular-nums">
                {formatCurrency(product.price)}
              </span>
              {/* Without this the bar shows a buyable-looking price for an
                  item that cannot be bought. */}
              {!inStock && (
                <span className="text-xs font-medium text-muted-foreground">
                  غير متوفر حالياً
                </span>
              )}
            </p>
          </div>
          {!inStock ? (
            <Button asChild size="lg" className="h-11">
              <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="size-4" />
                {whatsappLabel}
              </a>
            </Button>
          ) : mounted && quantity > 0 ? (
            stepper(true)
          ) : (
            <Button size="lg" className="h-11" onClick={handleAdd}>
              <ShoppingCart className="size-4" />
              أضف للسلة
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

function AssuranceRow({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-3 py-3">
      <Icon className="mt-0.5 size-5 shrink-0 text-primary" />
      <p className="leading-relaxed text-pretty text-muted-foreground">
        <span className="font-semibold text-foreground">{label}: </span>
        {children}
      </p>
    </li>
  );
}
