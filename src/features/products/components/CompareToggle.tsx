"use client";

import { useEffect, useState } from "react";

import { useCompareStore } from "@/stores/compareStore";
import { Button } from "@/shared/components/ui/Button";
import { ArrowRightLeft } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/**
 * `showLabel` renders "مقارنة" beside the icon. The two-arrow glyph alone does
 * not say "compare" to most shoppers; the product card stays icon-only for
 * space, the product page spells it out.
 */
export default function CompareToggle({
  productId,
  className,
  showLabel = false,
}: {
  productId: string;
  className?: string;
  showLabel?: boolean;
}) {
  const { ids, addItem, removeItem } = useCompareStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(timer);
  }, []);

  const isSelected = mounted && ids.includes(productId);

  const handleToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (isSelected) {
      removeItem(productId);
      toast.info("تمت إزالة المنتج من المقارنة");
    } else {
      if (ids.length >= 4) {
        toast.error("يمكنك مقارنة 4 منتجات كحد أقصى");
        return;
      }
      addItem(productId);
      toast.success("تمت إضافة المنتج إلى المقارنة");
    }
  };

  return (
    <Button
      size={showLabel ? "default" : "icon"}
      variant={isSelected ? "default" : "outline"}
      onClick={handleToggle}
      aria-pressed={isSelected}
      aria-label={isSelected ? "إزالة من المقارنة" : "إضافة إلى المقارنة"}
      className={cn("rounded-full shadow-sm", className)}
    >
      <ArrowRightLeft className="w-4 h-4" />
      {showLabel && <span>مقارنة</span>}
    </Button>
  );
}
