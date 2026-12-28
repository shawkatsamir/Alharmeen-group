import { describe, expect, it } from "vitest";
import {
  DIMENSIONS_HIGHLIGHT_KEY,
  countSpecs,
  groupSpecifications,
  isHighlightKey,
  pickSpecHighlights,
  visibleSpecGroupIds,
} from "./specifications";

describe("groupSpecifications", () => {
  it("returns an empty array for anything that is not a plain object", () => {
    expect(groupSpecifications(null)).toEqual([]);
    expect(groupSpecifications(undefined)).toEqual([]);
    expect(groupSpecifications({})).toEqual([]);
    expect(groupSpecifications([])).toEqual([]);
    expect(groupSpecifications("string")).toEqual([]);
    expect(groupSpecifications(42)).toEqual([]);
  });

  it("groups a real vacuum-cleaner spec set into labelled sections", () => {
    // Keys taken verbatim from the Tornado TVC-1600MD row.
    const groups = groupSpecifications({
      "النوع": "برميلية",
      "الضمان": "سنتان",
      "بلد المنشأ": "مصر",
      "موديل المنتج": "TVC-1600MD",
      "القدرة الكهربائية": "1600 وات",
      "قوة الشفط": "20 كيلو باسكال",
      "مستوى كفاءة الطاقة": "A",
      "الأبعاد - الطول": "40 سم",
      "الأبعاد - العرض": "28 سم",
      "الوزن الصافي": "5 كجم",
      "نوع الفلتر": "هيبا",
      "طول السلك": "5 متر",
    });

    const ids = groups.map((g) => g.id);
    // What the shopper compares on first; "معلومات عامة" last.
    expect(ids).toEqual(["performance", "dimensions", "details", "general"]);

    const byId = Object.fromEntries(groups.map((g) => [g.id, g]));
    expect(byId.general.label).toBe("معلومات عامة");
    expect(byId.general.entries.map((e) => e.key)).toEqual([
      "النوع",
      "الضمان",
      "بلد المنشأ",
      "موديل المنتج",
    ]);
    // Size reads width, depth, height, length, then weight (dimensionRank).
    expect(byId.dimensions.entries.map((e) => e.key)).toEqual([
      "الأبعاد - العرض",
      "الأبعاد - الطول",
      "الوزن الصافي",
    ]);
    expect(byId.details.entries.map((e) => e.key)).toEqual([
      "نوع الفلتر",
      "طول السلك",
    ]);
  });

  it("routes protection keys to safety rather than performance", () => {
    // "حماية ضغط المياه" contains a performance-ish word; safety must win.
    const groups = groupSpecifications({
      "حماية ضغط المياه": "نعم",
      "حماية الاحتراق الجاف": "نعم",
      "قفل ضد عبث الأطفال": "نعم",
      "الفصل التلقائي": "نعم",
      "القدرة الكهربائية": "1000 وات",
    });

    const byId = Object.fromEntries(groups.map((g) => [g.id, g]));
    expect(byId.safety.entries).toHaveLength(4);
    expect(byId.performance.entries.map((e) => e.key)).toEqual([
      "القدرة الكهربائية",
    ]);
  });

  it("handles the one row entered with English snake_case keys", () => {
    const groups = groupSpecifications({
      color: "استانلس",
      doors: "2",
      origin: "مصر",
      capacity_liters: "396",
      cooling_system: "نوفروست",
      energy_efficiency: "A+",
    });

    const all = groups.flatMap((g) => g.entries);
    const labels = Object.fromEntries(all.map((e) => [e.key, e.label]));
    expect(labels.color).toBe("اللون");
    // The unit goes on the value ("396 لتر"), not into the label as well.
    expect(labels.capacity_liters).toBe("السعة");
    expect(labels.energy_efficiency).toBe("مستوى كفاءة الطاقة");
    // `doors` has no translation, so it falls back to a humanized key.
    expect(labels.doors).toBe("عدد الأبواب");
  });

  it("humanizes an unknown English key instead of dropping it", () => {
    const groups = groupSpecifications({ some_new_field: "قيمة" });
    expect(groups[0].entries[0]).toMatchObject({
      key: "some_new_field",
      label: "some new field",
      value: "قيمة",
    });
  });

  it("drops keys whose value is empty, so no blank rows render", () => {
    const groups = groupSpecifications({
      "النوع": "برميلية",
      "الضمان": "",
      "بلد المنشأ": null,
      "الوزن الصافي": "   ",
    });
    expect(countSpecs(groups)).toBe(1);
    expect(groups[0].entries[0].key).toBe("النوع");
  });

  it("renders booleans as Arabic yes/no", () => {
    const groups = groupSpecifications({
      "قفل ضد عبث الأطفال": true,
      "إنذار صوتي": false,
    });
    const values = groups[0].entries.map((e) => e.value);
    expect(values).toEqual(["نعم", "لا"]);
  });

  it("flattens array and object values rather than printing [object Object]", () => {
    const groups = groupSpecifications({
      "الملحقات": ["فرشاة", "خرطوم"],
      "الأبعاد": { width: "60", height: "85" },
    });
    const all = groups.flatMap((g) => g.entries);
    expect(all.find((e) => e.key === "الملحقات")?.value).toBe("فرشاة، خرطوم");
    expect(all.find((e) => e.key === "الأبعاد")?.value).toContain("width: 60");
  });

  it("puts everything in the catch-all when nothing matches a rule", () => {
    const groups = groupSpecifications({ "خاصية غريبة": "قيمة" });
    expect(groups).toHaveLength(1);
    expect(groups[0].id).toBe("details");
    expect(groups[0].label).toBe("المواصفات التفصيلية");
  });

  it("scales from a 13-key product to a 48-key product with the same rules", () => {
    const thin = groupSpecifications({
      "النوع": "أ",
      "الضمان": "ب",
      "السعة": "ج",
    });
    expect(thin.length).toBeGreaterThan(0);
    expect(thin.length).toBeLessThanOrEqual(5);

    const wide: Record<string, string> = {};
    for (let i = 0; i < 48; i++) wide[`حماية رقم ${i}`] = "نعم";
    const fat = groupSpecifications(wide);
    expect(fat).toHaveLength(1);
    expect(countSpecs(fat)).toBe(48);
  });
});

describe("countSpecs", () => {
  it("sums entries across groups", () => {
    expect(countSpecs([])).toBe(0);
    expect(
      countSpecs(
        groupSpecifications({ "النوع": "أ", "الوزن الصافي": "ب", "س": "ج" }),
      ),
    ).toBe(3);
  });
});

describe("readable values", () => {
  const entry = (groups: ReturnType<typeof groupSpecifications>, key: string) =>
    groups.flatMap((g) => g.entries).find((e) => e.key === key);

  it("adds the unit to a bare number, and only to a bare number", () => {
    const groups = groupSpecifications({
      "السعة": "450",
      "الوزن الصافي": "74",
      "الأبعاد - العرض": "700",
      "القدرة الكهربائية": "900",
      "معدل الدوران": "1400",
      "عدد الأبواب": "2",
      "السعة اللترية": "396 لتر",
    });
    expect(entry(groups, "السعة")?.value).toBe("450 لتر");
    expect(entry(groups, "الوزن الصافي")?.value).toBe("74 كجم");
    expect(entry(groups, "الأبعاد - العرض")?.value).toBe("700 مم");
    expect(entry(groups, "القدرة الكهربائية")?.value).toBe("900 وات");
    expect(entry(groups, "معدل الدوران")?.value).toBe("1400 لفة في الدقيقة");
    expect(entry(groups, "عدد الأبواب")?.value).toBe("2 باب");
    expect(entry(groups, "السعة اللترية")?.value).toBe("396 لتر");
  });

  it("takes the capacity unit from the category", () => {
    const washer = groupSpecifications({ "السعة": "8" }, { categorySlug: "washing-machines" });
    const dishwasher = groupSpecifications({ "السعة": "15" }, { categorySlug: "dish-washers" });
    expect(entry(washer, "السعة")?.value).toBe("8 كجم");
    expect(entry(dishwasher, "السعة")?.value).toBe("15 فرد");
  });

  it("moves a unit written into the key onto the value", () => {
    const groups = groupSpecifications({ "الوزن الصافي (كجم)": "79" });
    expect(entry(groups, "الوزن الصافي")).toMatchObject({
      label: "الوزن الصافي",
      value: "79 كجم",
    });
  });

  it("drops placeholder values", () => {
    const groups = groupSpecifications({ "السعة اللترية للفريزر": "-", "السعة": "338 لتر" });
    expect(countSpecs(groups)).toBe(1);
  });

  it("splits a combined dimension string into one row per axis", () => {
    const groups = groupSpecifications({
      "أبعاد المنتج (العرض × العمق × الارتفاع)": "595*695*1724 مم",
      "أبعاد (العرض × العمق × الارتفاع)": "895*595*770 ملم",
    });
    const dims = groups.find((g) => g.id === "dimensions")!;
    expect(dims.entries.map((e) => [e.key, e.value])).toEqual([
      ["أبعاد المنتج - العرض", "595 مم"],
      ["الأبعاد - العرض", "895 مم"],
      ["أبعاد المنتج - العمق", "695 مم"],
      ["الأبعاد - العمق", "595 مم"],
      ["أبعاد المنتج - الارتفاع", "1724 مم"],
      ["الأبعاد - الارتفاع", "770 مم"],
    ]);
  });

  it("leaves a combined key alone when its value does not parse", () => {
    const groups = groupSpecifications({ "أبعاد المنتج (العرض × العمق × الارتفاع)": "حسب الطلب" });
    expect(groups.flatMap((g) => g.entries)[0].value).toBe("حسب الطلب");
  });

  it("expands the English dimension and weight objects", () => {
    const groups = groupSpecifications({
      dimensions: { depth_mm: 680, width_mm: 645, height_mm: 1670 },
      weight: { net_kg: 66, gross_kg: 73 },
    });
    const dims = groups.find((g) => g.id === "dimensions")!;
    expect(dims.entries.map((e) => `${e.key}: ${e.value}`)).toEqual([
      "الأبعاد - العرض: 645 مم",
      "الأبعاد - العمق: 680 مم",
      "الأبعاد - الارتفاع: 1670 مم",
      "الوزن الصافي: 66 كجم",
      "الوزن الإجمالي: 73 كجم",
    ]);
  });

  it("orders size as width, depth, height, then weight, own size before packaging", () => {
    const groups = groupSpecifications({
      "الوزن الصافي": "74 كجم",
      "الأبعاد - العرض": "700 مم",
      "الأبعاد - العمق": "720 مم",
      "الوزن الإجمالي": "83 كجم",
      "الأبعاد الإجمالية (العرض × العمق × الارتفاع)": "571*452*357 مم",
      "الأبعاد - الارتفاع": "1670 مم",
    });
    const keys = groups.find((g) => g.id === "dimensions")!.entries.map((e) => e.key);
    expect(keys).toEqual([
      "الأبعاد - العرض",
      "الأبعاد - العمق",
      "الأبعاد - الارتفاع",
      "الأبعاد الإجمالية - العرض",
      "الأبعاد الإجمالية - العمق",
      "الأبعاد الإجمالية - الارتفاع",
      "الوزن الصافي",
      "الوزن الإجمالي",
    ]);
  });
});

describe("visibleSpecGroupIds", () => {
  const group = (id: string, n: number) => ({
    id,
    label: id,
    entries: Array.from({ length: n }, (_, i) => ({ key: `${id}${i}`, label: "", value: "x" })),
  });

  it("shows whole groups until the next would pass the threshold", () => {
    const visible = visibleSpecGroupIds([group("general", 5), group("performance", 6), group("safety", 4)]);
    expect([...visible]).toEqual(["general", "performance"]);
  });

  it("always shows the dimensions group, even past the threshold", () => {
    const visible = visibleSpecGroupIds([
      group("general", 8),
      group("performance", 6),
      group("dimensions", 7),
      group("safety", 4),
    ]);
    expect([...visible]).toEqual(["general", "dimensions"]);
  });

  it("shows everything when only one or two rows would fold", () => {
    const visible = visibleSpecGroupIds([group("general", 11), group("safety", 2)]);
    expect(visible.size).toBe(2);
  });
});

describe("pickSpecHighlights", () => {
  it("returns an empty array when there is nothing to show", () => {
    expect(pickSpecHighlights(null)).toEqual([]);
    expect(pickSpecHighlights({})).toEqual([]);
  });

  it("picks a fridge's capacity and cooling, then its composed size", () => {
    const picked = pickSpecHighlights({
      "بلد المنشأ": "مصر",
      "النوع": "ثلاجة 2 باب",
      "السعة": "450",
      "نظام التبريد": "نوفروست",
      "مستوى كفاءة الطاقة": "(A) تعمل بأعلى كفاءة للطاقة",
      "الأبعاد - العرض": "700",
      "الأبعاد - العمق": "720",
      "الأبعاد - الارتفاع": "1670",
    });
    expect(picked.map((e) => [e.key, e.value])).toEqual([
      // Three concepts matched; the third is dropped to keep rows even.
      ["السعة", "450 لتر"],
      ["نظام التبريد", "نوفروست"],
      [DIMENSIONS_HIGHLIGHT_KEY, "عرض 700 · عمق 720 · ارتفاع 1670 مم"],
    ]);
  });

  it("finds microwave power under its long key and never shows النوع or بلد المنشأ", () => {
    const picked = pickSpecHighlights({
      "النوع": "ميكروويف بشواية",
      "بلد المنشأ": "مصر",
      "السعة": "36 لتر",
      "القدرة الكهربائية - ميكروويف": "1000 وات",
      "القدرة الكهربائية - شواية": "1100 وات",
    });
    expect(picked.map((e) => e.key)).toEqual(["السعة", "القدرة الكهربائية - ميكروويف"]);
  });

  it("composes size from a combined dimension string", () => {
    const picked = pickSpecHighlights({
      "السعة": "338 لتر",
      "أبعاد المنتج (العرض × العمق × الارتفاع)": "595*695*1724 مم",
      "أبعاد الصندوق (العرض × العمق × الارتفاع)": "655*735*1770 مم",
    });
    expect(picked.at(-1)?.value).toBe("عرض 595 · عمق 695 · ارتفاع 1724 مم");
  });

  it("caps concept entries at the limit and adds the size after them", () => {
    const picked = pickSpecHighlights(
      {
        "السعة": "8 كجم",
        "معدل الدوران": "1400",
        "نوع التحميل": "أمامي",
        "الأبعاد - العرض": "600",
        "الأبعاد - العمق": "500",
        "الأبعاد - الارتفاع": "845",
      },
      2,
    );
    expect(picked.map((e) => e.key)).toEqual(["السعة", "معدل الدوران", DIMENSIONS_HIGHLIGHT_KEY]);
  });

  it("returns nothing when the product has only non-highlight keys", () => {
    expect(pickSpecHighlights({ "طول السلك": "5 متر", "النوع": "برميلية" })).toEqual([]);
  });
});

describe("pickSpecHighlights edge cases", () => {
  it("composes size from bare العرض / العمق / الارتفاع keys", () => {
    const picked = pickSpecHighlights({ "العرض": "800 مم", "العمق": "740 مم", "الارتفاع": "1850 مم" });
    expect(picked.map((e) => e.value)).toEqual(["عرض 800 · عمق 740 · ارتفاع 1850 مم"]);
  });

  it("refuses to compose a size whose axes use different units", () => {
    const picked = pickSpecHighlights({
      "الأبعاد - العرض": "60 سم",
      "الأبعاد - العمق": "550 مم",
      "الأبعاد - الارتفاع": "850 مم",
    });
    expect(picked.some((e) => e.key === DIMENSIONS_HIGHLIGHT_KEY)).toBe(false);
  });

  it("skips keys the page states elsewhere, such as the variant axis", () => {
    const picked = pickSpecHighlights(
      { "عدد الشعلات": "5", "نوع الشاشة": "ديجيتال" },
      4,
      { excludeKeys: ["نوع الشاشة"] },
    );
    expect(picked.map((e) => e.key)).toEqual(["عدد الشعلات"]);
  });

  it("does not fill a slot with a value that states an absence", () => {
    const picked = pickSpecHighlights({ "السعة": "238 لتر", "نوع الموتور": "عادي", "نوع الشاشة": "بدون شاشة" });
    // A single entry is kept: dropping it would leave the box empty.
    expect(picked.map((e) => e.key)).toEqual(["السعة"]);
  });

  it("reads the English size object even when it was saved as text", () => {
    const groups = groupSpecifications({
      dimensions: "depth_mm: 680، width_mm: 645، height_mm: 1670",
      weight: "net_kg: 66، gross_kg: 73",
    });
    const keys = groups.flatMap((g) => g.entries).map((e) => `${e.key}: ${e.value}`);
    expect(keys).toEqual([
      "الأبعاد - العرض: 645 مم",
      "الأبعاد - العمق: 680 مم",
      "الأبعاد - الارتفاع: 1670 مم",
      "الوزن الصافي: 66 كجم",
      "الوزن الإجمالي: 73 كجم",
    ]);
  });

  it("leaves ordinary text containing a colon alone", () => {
    const groups = groupSpecifications({ "التحكم": "لمس: شاشة أمامية" });
    expect(groups.flatMap((g) => g.entries)[0].value).toBe("لمس: شاشة أمامية");
  });
});

describe("isHighlightKey", () => {
  it("covers concept keys and size axes, not النوع or بلد المنشأ", () => {
    expect(isHighlightKey("السعة")).toBe(true);
    expect(isHighlightKey("القدرة الكهربائية - ميكروويف")).toBe(true);
    expect(isHighlightKey("الأبعاد - الارتفاع")).toBe(true);
    expect(isHighlightKey("النوع")).toBe(false);
    expect(isHighlightKey("بلد المنشأ")).toBe(false);
  });
});
