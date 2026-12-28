/**
 * Specification grouping.
 *
 * Products store `specifications` as a flat jsonb object. Real catalog data
 * ranges from 13 keys (dishwashers) to 48 (gas water heaters), and the keys are
 * category-shaped rather than brand-shaped: a Hoover, a Tornado and a Sharp
 * vacuum share ~90% of their keys, while a vacuum and a washing machine share
 * almost none.
 *
 * Rather than maintain one hand-written template per category, groups are
 * derived from the key names themselves. That keeps a single product-page
 * design working for every category, including ones added later, and degrades
 * to a single "detailed" group when nothing matches.
 *
 * This module is deliberately import-free so it can be unit-tested with no
 * mocks, in the same spirit as `features/orders/constants/order-status.ts`.
 */

export interface SpecEntry {
  key: string;
  label: string;
  value: string;
}

export interface SpecGroup {
  id: string;
  label: string;
  entries: SpecEntry[];
}

/**
 * A handful of products were entered with English snake_case keys instead of
 * Arabic. Translate the known ones; anything else falls back to a humanized
 * form of the raw key so an unexpected key renders rather than disappearing.
 */
const ENGLISH_KEY_LABELS: Record<string, string> = {
  brand: "الماركة",
  capacity: "السعة",
  capacity_liters: "السعة",
  color: "اللون",
  colors: "الألوان",
  cooling_system: "نظام التبريد",
  dimensions: "الأبعاد",
  doors: "عدد الأبواب",
  energy_efficiency: "مستوى كفاءة الطاقة",
  model: "موديل المنتج",
  origin: "بلد المنشأ",
  power: "القدرة الكهربائية",
  type: "النوع",
  warranty: "الضمان",
  weight: "الوزن",
};

interface GroupRule {
  id: string;
  label: string;
  /** Ordered: the first rule that matches a key wins. */
  match: (key: string) => boolean;
}

const startsWithAny = (key: string, prefixes: string[]) =>
  prefixes.some((p) => key.startsWith(p));

const isAnyOf = (key: string, exact: string[]) => exact.includes(key);

/**
 * Order matters. More specific rules come first so that e.g.
 * "حماية ضغط المياه" lands in safety rather than performance, and
 * "الأبعاد - العرض" lands in dimensions rather than the catch-all.
 */
const GROUP_RULES: GroupRule[] = [
  {
    id: "dimensions",
    label: "الأبعاد والوزن",
    match: (key) =>
      startsWithAny(key, ["الأبعاد", "الابعاد", "أبعاد", "ابعاد", "الوزن", "dimensions", "weight"]) ||
      isAnyOf(key, ["المقاس", "الحجم", "قطر المدخنة", "العرض", "العمق", "الارتفاع", "الطول"]),
  },
  {
    id: "safety",
    label: "الأمان والحماية",
    match: (key) =>
      startsWithAny(key, ["حماية", "قفل ضد", "نظام الإشعال", "نظام الاشعال"]) ||
      isAnyOf(key, [
        "الفصل التلقائي",
        "إنذار صوتي",
        "انذار صوتي",
        "مؤشر البطارية",
        "علبة البطاريات",
      ]),
  },
  {
    id: "performance",
    label: "الأداء والطاقة",
    match: (key) =>
      startsWithAny(key, [
        "القدرة الكهربائية",
        "قوة الشفط",
        "معدل الدوران",
        "مستوى كفاءة الطاقة",
        "كفاءة الطاقة",
        "energy_efficiency",
        "power",
      ]) ||
      isAnyOf(key, [
        "السعة",
        "capacity",
        "capacity_liters",
        "مستوى الضوضاء",
        "عدد مستويات الطاقة",
        "نظام الطاقة",
        "التبديل بين مصادر الطاقة",
        "نظام التبريد",
        "cooling_system",
      ]),
  },
  {
    id: "general",
    label: "معلومات عامة",
    match: (key) =>
      isAnyOf(key, [
        "موديل المنتج",
        "model",
        "بلد المنشأ",
        "origin",
        "النوع",
        "type",
        "الألوان",
        "اللون",
        "color",
        "colors",
        "الضمان",
        "warranty",
        "الماركة",
        "brand",
      ]),
  },
];

const CATCH_ALL: Omit<GroupRule, "match"> = {
  id: "details",
  label: "المواصفات التفصيلية",
};

/** Turn `capacity_liters` into `capacity liters` for unknown English keys. */
function humanizeKey(key: string): string {
  return ENGLISH_KEY_LABELS[key] ?? key.replace(/_/g, " ").trim();
}

function stringifyValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "نعم" : "لا";
  if (Array.isArray(value)) return value.map(stringifyValue).filter(Boolean).join("، ");
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${humanizeKey(k)}: ${stringifyValue(v)}`)
      .join("، ");
  }
  return String(value).trim();
}

/** Context that changes how a value reads, e.g. which unit a bare capacity is in. */
export interface SpecOptions {
  /** `categories.slug` of the product's leaf category. */
  categorySlug?: string | null;
}

export interface HighlightOptions extends SpecOptions {
  /**
   * Keys the page already states elsewhere, e.g. the variant group's axes,
   * which the swatch row names right above the highlights.
   */
  excludeKeys?: readonly string[];
}

/** Values that mean "nothing here". A row of "-" is worse than no row. */
const PLACEHOLDER_VALUES = new Set(["-", "–", "—", "_", "--"]);

const BARE_NUMBER = /^\d+(?:[.,]\d+)?$/;

/** A unit written into the key, `الوزن الصافي (كجم)`, belongs on the value. */
const KEY_UNIT = /\s*\((كجم|لتر|مم|ملم|سم|وات|واط)\)\s*$/;

const normalizeUnit = (unit: string) =>
  unit === "ملم" ? "مم" : unit === "واط" ? "وات" : unit;

/** Capacity is litres for most appliances, but not for every category. */
function capacityUnit(categorySlug?: string | null): string {
  if (categorySlug === "washing-machines") return "كجم";
  if (categorySlug === "dish-washers") return "فرد";
  return "لتر";
}

/**
 * The unit a bare number under this key is measured in, or null when the key
 * is a count or has no fixed unit. Applied only to a value that is a number
 * and nothing else: "450" becomes "450 لتر", "450 لتر" is left alone.
 */
function unitForKey(key: string, options: SpecOptions): string | null {
  if (key === "capacity_liters") return "لتر";
  if (/^(السعة|سعة)/.test(key) || key === "capacity") {
    return capacityUnit(options.categorySlug);
  }
  if (/^(الأبعاد|الابعاد|أبعاد|ابعاد|العرض|العمق|الارتفاع|الطول)/.test(key)) return "مم";
  if (/^الوزن/.test(key)) return "كجم";
  if (/^(القدرة الكهربائية|قوة الشفط|طاقة الشواية)/.test(key)) return "وات";
  if (key === "معدل الدوران") return "لفة في الدقيقة";
  // Doors read "2 باب" in the catalogue's own copy; other counts stay bare.
  if (key === "عدد الأبواب" || key === "doors") return "باب";
  return null;
}

/**
 * `أبعاد المنتج (العرض × العمق × الارتفاع)` = `595*695*1724 مم` packs three
 * facts into one left-to-right string under a right-to-left label, so readers
 * pair العرض with the wrong number. Split into one row per axis, the shape the
 * rest of the catalogue already uses.
 */
const COMBINED_DIMENSIONS_KEY =
  /^(.*?)\s*\(\s*العرض\s*[×xX*]\s*العمق\s*[×xX*]\s*الارتفاع\s*\)\s*$/;
const COMBINED_DIMENSIONS_VALUE =
  /^\s*(\d+(?:[.,]\d+)?)\s*[×xX*]\s*(\d+(?:[.,]\d+)?)\s*[×xX*]\s*(\d+(?:[.,]\d+)?)\s*(مم|ملم|سم)?\s*$/;

/** Known sub-keys of the one product entered with English object values. */
const OBJECT_SUBKEYS: Record<string, { key: string; unit: string }> = {
  width_mm: { key: "الأبعاد - العرض", unit: "مم" },
  depth_mm: { key: "الأبعاد - العمق", unit: "مم" },
  height_mm: { key: "الأبعاد - الارتفاع", unit: "مم" },
  net_kg: { key: "الوزن الصافي", unit: "كجم" },
  gross_kg: { key: "الوزن الإجمالي", unit: "كجم" },
};

interface RawEntry {
  key: string;
  label: string;
  value: string;
}

/**
 * `"depth_mm: 680، width_mm: 645"`: the English object shape saved as text.
 * Parsed only when every part is a known sub-key, so free text never matches.
 */
function parseSubkeyString(value: unknown): Record<string, string> | null {
  if (typeof value !== "string" || !value.includes(":")) return null;
  const parts = value.split(/[،,]\s*/).map((part) => part.split(":").map((x) => x.trim()));
  if (parts.length === 0) return null;
  const out: Record<string, string> = {};
  for (const part of parts) {
    if (part.length !== 2 || !(part[0] in OBJECT_SUBKEYS) || !part[1]) return null;
    out[part[0]] = part[1];
  }
  return out;
}

/** One raw spec pair in, zero or more display rows out. */
function expandEntry(rawKey: string, rawValue: unknown, options: SpecOptions): RawEntry[] {
  let key = rawKey.trim();
  rawValue = parseSubkeyString(rawValue) ?? rawValue;

  // English object values with only known sub-keys become proper rows.
  if (rawValue && typeof rawValue === "object" && !Array.isArray(rawValue)) {
    const sub = Object.entries(rawValue as Record<string, unknown>);
    if (sub.length > 0 && sub.every(([k]) => k in OBJECT_SUBKEYS)) {
      return sub.flatMap(([k, v]) => {
        const value = stringifyValue(v);
        if (!value) return [];
        const target = OBJECT_SUBKEYS[k];
        return [{ key: target.key, label: target.key, value: BARE_NUMBER.test(value) ? `${value} ${target.unit}` : value }];
      });
    }
  }

  let value = stringifyValue(rawValue);
  if (!value || PLACEHOLDER_VALUES.has(value)) return [];

  const combined = key.match(COMBINED_DIMENSIONS_KEY);
  const numbers = combined ? value.match(COMBINED_DIMENSIONS_VALUE) : null;
  if (combined && numbers) {
    const base = combined[1].trim() === "أبعاد" ? "الأبعاد" : combined[1].trim() || "الأبعاد";
    const unit = normalizeUnit(numbers[4] ?? "مم");
    return (["العرض", "العمق", "الارتفاع"] as const).map((axis, i) => {
      const axisKey = `${base} - ${axis}`;
      return { key: axisKey, label: axisKey, value: `${numbers[i + 1]} ${unit}` };
    });
  }

  let label = humanizeKey(key);
  const keyUnit = key.match(KEY_UNIT);
  if (keyUnit) {
    key = key.replace(KEY_UNIT, "").trim();
    label = key;
    if (BARE_NUMBER.test(value)) value = `${value} ${normalizeUnit(keyUnit[1])}`;
  } else if (BARE_NUMBER.test(value)) {
    const unit = unitForKey(key, options);
    if (unit) value = `${value} ${unit}`;
  }

  return [{ key, label, value }];
}

/**
 * Reading order inside "الأبعاد والوزن": width, depth, height, then weight,
 * with the product's own size before its packaging size. Insertion order put
 * weight between width and depth and left height last.
 */
function dimensionRank(key: string): number {
  const packaging = /(الإجمالية|الصندوق)/.test(key) ? 10 : 0;
  if (/العرض$/.test(key)) return packaging + 1;
  if (/العمق$/.test(key)) return packaging + 2;
  if (/الارتفاع$/.test(key)) return packaging + 3;
  if (/الطول$/.test(key)) return packaging + 4;
  if (key.startsWith("الوزن الصافي")) return 30;
  if (key.startsWith("الوزن الإجمالي")) return 31;
  if (key.startsWith("الوزن")) return 32;
  return 20 + packaging;
}

/**
 * Group a raw `specifications` object into labelled sections.
 * Returns `[]` for null/empty/non-object input so callers can skip the section
 * entirely rather than render an empty heading.
 *
 * Values are made readable on the way through, never in the database: units
 * are added to bare numbers, combined dimension strings are split per axis,
 * and placeholder values are dropped.
 */
export function groupSpecifications(
  specifications: unknown,
  options: SpecOptions = {},
): SpecGroup[] {
  if (
    !specifications ||
    typeof specifications !== "object" ||
    Array.isArray(specifications)
  ) {
    return [];
  }

  const buckets = new Map<string, SpecGroup>();
  const seen = new Set<string>();

  for (const [rawKey, rawValue] of Object.entries(
    specifications as Record<string, unknown>,
  )) {
    for (const entry of expandEntry(rawKey, rawValue, options)) {
      // An expanded row must not duplicate a row the product already has.
      if (seen.has(entry.key)) continue;
      seen.add(entry.key);

      const rule = GROUP_RULES.find((r) => r.match(entry.key));
      const groupId = rule?.id ?? CATCH_ALL.id;
      const groupLabel = rule?.label ?? CATCH_ALL.label;

      if (!buckets.has(groupId)) {
        buckets.set(groupId, { id: groupId, label: groupLabel, entries: [] });
      }
      buckets.get(groupId)!.entries.push(entry);
    }
  }

  const dimensions = buckets.get("dimensions");
  if (dimensions) {
    // Array.prototype.sort is stable, so equal ranks keep insertion order.
    dimensions.entries.sort((a, b) => dimensionRank(a.key) - dimensionRank(b.key));
  }

  // What the shopper compares on comes first. "معلومات عامة" (type, origin,
  // colour, model) comes last: the title, swatches and SKU already say most
  // of it, and it used to fill the rows shown before the fold.
  const order = ["performance", "dimensions", "safety", "details", "general"];
  return order
    .map((id) => buckets.get(id))
    .filter((g): g is SpecGroup => Boolean(g));
}

/** Total number of renderable spec rows, for "show all" thresholds. */
export function countSpecs(groups: SpecGroup[]): number {
  return groups.reduce((sum, g) => sum + g.entries.length, 0);
}

/** Roughly how many rows show before "عرض كل المواصفات". */
export const SPEC_COLLAPSE_THRESHOLD = 12;

/** Folding away this few rows costs a click for nothing, so show them. */
const MIN_HIDDEN_ROWS = 3;

/**
 * Which groups show while the spec table is collapsed. Whole groups only, so
 * the cut never lands inside one: on a fridge it used to fall between depth
 * and height, hiding the one number that says whether it fits. Groups show in
 * order until the next would pass the threshold, then stop; "الأبعاد والوزن"
 * always shows. Returns every id when nothing worth folding remains.
 */
export function visibleSpecGroupIds(
  groups: SpecGroup[],
  threshold = SPEC_COLLAPSE_THRESHOLD,
): Set<string> {
  const visible = new Set<string>();
  let shown = 0;
  let open = true;
  groups.forEach((group, i) => {
    const fits = shown + group.entries.length <= threshold;
    if (open && (i === 0 || fits)) {
      visible.add(group.id);
      shown += group.entries.length;
      return;
    }
    open = false;
    if (group.id === "dimensions") {
      visible.add(group.id);
      shown += group.entries.length;
    }
  });
  const hidden = countSpecs(groups) - shown;
  return hidden < MIN_HIDDEN_ROWS ? new Set(groups.map((g) => g.id)) : visible;
}

/**
 * The few specs worth surfacing next to the price, chosen by what a shopper
 * compares on rather than by a flat key list.
 *
 * Each concept lists the keys that express it, best first; the first key a
 * product has wins the slot. "النوع" (restates the title), "بلد المنشأ",
 * "الضمان" (has its own buy-box row), colour and model are deliberately in
 * none of them. Size is composed from the width/depth/height rows, because
 * whether an appliance fits the kitchen is the question the old list never
 * answered.
 */
const HIGHLIGHT_CONCEPTS: string[][] = [
  // How much it holds.
  ["السعة", "السعة اللترية", "السعة الإجمالية", "capacity_liters", "capacity", "سعة حاوية الأتربة"],
  // How strong or fast it is.
  [
    "القدرة الكهربائية - ميكروويف",
    "القدرة الكهربائية",
    "قوة الشفط",
    "معدل الدوران",
    "عدد الشعلات",
    "power",
  ],
  // How it works.
  [
    "نظام التبريد",
    "cooling_system",
    "نوع التحميل",
    "القدرة الكهربائية - شواية",
    "طاقة الشواية",
    "الموتور",
    "نوع الموتور",
  ],
  // What it costs to run.
  ["مستوى كفاءة الطاقة", "energy_efficiency"],
  // Useful when the slots above are not all filled.
  ["التحكم", "عدد الأبواب", "عدد الادراج", "عدد الارفف", "نوع الشاشة"],
];

const HIGHLIGHT_KEYS = HIGHLIGHT_CONCEPTS.flat();

/** `الأبعاد - العرض`, `أبعاد المنتج - العمق`, or a bare `الارتفاع`. */
const DIMENSION_AXIS_KEY =
  /^(?:(?:الأبعاد|أبعاد|الابعاد|ابعاد).*\s-\s)?(العرض|العمق|الارتفاع)$/;

/** True when the key can surface next to the price via `pickSpecHighlights`. */
export function isHighlightKey(key: string): boolean {
  return HIGHLIGHT_KEYS.includes(key) || DIMENSION_AXIS_KEY.test(key);
}

/** Key of the composed size highlight; never a real spec key. */
export const DIMENSIONS_HIGHLIGHT_KEY = "__dimensions";

const MEASURE = /^(\d+(?:[.,]\d+)?)\s*(مم|سم|م)?$/;

/**
 * "عرض 595 · عمق 695 · ارتفاع 1724 مم" from the product's own (not
 * packaging) size rows. Each number carries its axis name, so the line reads
 * the same whichever direction the eye scans; a bare "595 × 695 × 1724"
 * depended on bidi order and read backwards to anyone used to the W × D × H
 * on a manufacturer's sheet. Refuses when an axis is missing or the units
 * differ, rather than printing a wrong size.
 */
function composeDimensions(entries: SpecEntry[]): SpecEntry | null {
  const own = entries.filter(
    (e) => DIMENSION_AXIS_KEY.test(e.key) && !/(الإجمالية|الصندوق)/.test(e.key),
  );
  const axes = (["العرض", "العمق", "الارتفاع"] as const).map((name) => {
    const entry = own.find((e) => e.key.endsWith(name));
    const match = entry?.value.match(MEASURE);
    return match ? { number: match[1], unit: match[2] ?? "مم" } : null;
  });
  if (axes.some((a) => !a)) return null;
  const [w, d, h] = axes as { number: string; unit: string }[];
  if (w.unit !== d.unit || d.unit !== h.unit) return null;
  return {
    key: DIMENSIONS_HIGHLIGHT_KEY,
    label: "الأبعاد",
    value: `عرض ${w.number} · عمق ${d.number} · ارتفاع ${h.number} ${w.unit}`,
  };
}

/** A value that states an absence ("عادي", "بدون شاشة") is not a highlight. */
const NON_FACT = /^(عادي|لا|بدون(\s.*)?|غير متوفر|غير متاح)$/;

/** "(A) تعمل بأعلى كفاءة…" reads as "A" in a 150px slot. */
function shortenRating(entry: SpecEntry): SpecEntry {
  if (entry.key !== "مستوى كفاءة الطاقة" && entry.key !== "energy_efficiency") return entry;
  const rating = entry.value.match(/^\(?\s*([A-G]\+{0,3})\s*\)?/);
  return rating ? { ...entry, value: rating[1] } : entry;
}

/**
 * Up to `limit` concept entries, one per concept in concept order, then the
 * composed size when the product has width, depth and height.
 *
 * The buy box lays these out two per row, with the size on a full row of its
 * own (it is too long for half a phone's width). So the concept entries are
 * kept to an even count, dropping the lowest-priority one rather than leaving
 * half a row empty.
 */
export function pickSpecHighlights(
  specifications: unknown,
  limit = 4,
  options: HighlightOptions = {},
): SpecEntry[] {
  const all = groupSpecifications(specifications, options).flatMap((g) => g.entries);
  if (all.length === 0) return [];

  const excluded = new Set(options.excludeKeys ?? []);
  const byKey = new Map(
    all
      .filter((e) => !excluded.has(e.key) && !NON_FACT.test(e.value))
      .map((e) => [e.key, e]),
  );

  const picked: SpecEntry[] = [];
  for (const concept of HIGHLIGHT_CONCEPTS) {
    if (picked.length >= limit) break;
    const key = concept.find((k) => byKey.has(k));
    if (key) picked.push(shortenRating(byKey.get(key)!));
  }
  if (picked.length % 2 === 1 && picked.length > 1) picked.pop();

  const size = composeDimensions(all);
  if (size) picked.push(size);
  return picked;
}
