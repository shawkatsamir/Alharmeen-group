import { describe, expect, it } from "vitest";
import {
  SHOP_WHATSAPP_FALLBACK,
  buildProductWhatsappLink,
  toWhatsappDigits,
} from "./product-whatsapp";

describe("toWhatsappDigits", () => {
  it("converts a local Egyptian number to international form", () => {
    expect(toWhatsappDigits("010 3172 2719")).toBe("201031722719");
  });

  it("keeps an international number and strips a 00 prefix or plus sign", () => {
    expect(toWhatsappDigits("+201031722719")).toBe("201031722719");
    expect(toWhatsappDigits("00201031722719")).toBe("201031722719");
  });

  it("returns an empty string for a blank setting", () => {
    expect(toWhatsappDigits("")).toBe("");
    expect(toWhatsappDigits(null)).toBe("");
  });
});

describe("buildProductWhatsappLink", () => {
  const base = {
    name: "ثلاجة شارب 450 لتر ",
    sku: "SJ-GV58G-BK",
    url: "https://alharmaingroup.com/product/x",
  };

  it("falls back to the published shop number when none is configured", () => {
    const link = buildProductWhatsappLink({ ...base, number: "", inStock: true });
    expect(link.startsWith(`https://wa.me/${SHOP_WHATSAPP_FALLBACK}?text=`)).toBe(true);
  });

  it("prefills the product name, model and URL", () => {
    const link = buildProductWhatsappLink({ ...base, number: "01000000000", inStock: true });
    const text = decodeURIComponent(link.split("?text=")[1]);
    expect(link.startsWith("https://wa.me/201000000000?")).toBe(true);
    expect(text).toBe(
      "مرحباً، عندي سؤال عن ثلاجة شارب 450 لتر (SJ-GV58G-BK)\nhttps://alharmaingroup.com/product/x",
    );
  });

  it("asks about availability when the product is out of stock", () => {
    const link = buildProductWhatsappLink({ ...base, sku: null, number: "", inStock: false });
    const text = decodeURIComponent(link.split("?text=")[1]);
    expect(text.startsWith("مرحباً، أريد أن أعرف موعد توفر ثلاجة شارب 450 لتر\n")).toBe(true);
  });
});
