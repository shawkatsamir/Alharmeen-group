#!/usr/bin/env node
/**
 * One-off: turn legacy `products.description_ar` HTML into a `feature_grid`
 * content block, for REVIEW. It writes nothing to the database.
 *
 *   node scripts/legacy-description-to-features.mjs [outDir]
 *
 * Output (default `scripts/.out/`, gitignored):
 *   legacy-feature-review.md   one section per product: kept features, dropped lines
 *   legacy-feature-blocks.sql  UPDATE statements, applied only after review
 *
 * Why: the legacy HTML restates the title and the specs and buries the only
 * unique text (the feature explanations) between them. The product page now
 * shows each fact once: specs in the table, features as title + paragraph.
 * See docs/products-and-variants.md, "Product content contract".
 *
 * The HTML was hand-typed and uses only br, div, h2, h3, li, p, span, strong
 * (survey in src/features/products/lib/rich-content.ts), so a tag-level
 * scan is enough. Anything it is unsure of is listed under "dropped" for a
 * human to rescue. `description_ar` itself is never modified.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const outDir = process.argv[2] ?? "scripts/.out";

function readEnv(path) {
  const env = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

const env = readEnv(".env.local");
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL / _PUBLISHABLE_KEY missing in .env.local");
  process.exit(1);
}

/** Labels that are specs, not features: the spec table already states them. */
const SPEC_LABEL = new RegExp(
  [
    "سع[ةه]", "عدد", "لون", "الألوان", "أبعاد", "ابعاد", "الأبعاد", "وزن",
    "ضمان", "بلد المنشأ", "كفاءة الطاقة", "معدل الدوران", "عرض الباب",
    "زاوية", "موديل", "القدرة", "النوع", "الجهد", "التردد", "المقاس",
    "الارتفاع", "العرض", "العمق", "نظام التبريد", "الماركة",
  ].join("|"),
);

/** Headings that group content rather than name a feature. */
const SECTION_HEADING =
  /^(المميزات|المزايا|المواصفات|مواصفات|أهم|اهم|خصائص|الخصائص|مميزات|الأبعاد|ملاحظات)/;

const decode = (s) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

const clean = (s) =>
  decode(s.replace(/<[^>]+>/g, " "))
    .replace(/ـ/g, "") // tatweel
    .replace(/\s+/g, " ")
    .trim();

const stripColon = (s) => s.replace(/[:：]\s*$/, "").trim();

/** Flatten the HTML into block-level units: { tag, label, text }. */
function units(html) {
  const out = [];
  const re = /<(h2|h3|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[1].toLowerCase();
    const inner = m[2];
    const strong = inner.match(/^\s*<strong\b[^>]*>([\s\S]*?)<\/strong>/i);
    const label = strong ? clean(strong[1]) : "";
    const text = clean(strong ? inner.slice(strong[0].length) : inner);
    out.push({ tag, label, text: label ? text : clean(inner) });
  }
  return out;
}

function toFeatures(html) {
  const kept = [];
  const dropped = [];
  const list = units(html);

  for (let i = 0; i < list.length; i++) {
    const u = list[i];

    if (u.tag === "h2" || u.tag === "h3") {
      // "<h3>Feature name:</h3><p>long explanation</p>" is a feature; a section
      // heading ("المميزات الرئيسية") or the title restated is not.
      const next = list[i + 1];
      const heading = stripColon(u.text);
      if (
        i > 0 &&
        !SECTION_HEADING.test(heading) &&
        next?.tag === "p" &&
        !next.label &&
        next.text.length > 90
      ) {
        const parts = [];
        while (i + 1 < list.length && list[i + 1].tag === "p" && !list[i + 1].label) {
          parts.push(list[++i].text);
        }
        kept.push({ title: heading, body: parts.join(" ") });
      } else {
        dropped.push(`[عنوان] ${u.text}`);
      }
      continue;
    }

    if (u.label) {
      const title = stripColon(u.label);
      let body = u.text.replace(/^[:：]\s*/, "");

      // "<p><strong>Title:</strong></p><p>body…</p>": pull following plain lines.
      if (!body) {
        const parts = [];
        while (i + 1 < list.length && list[i + 1].tag === "p" && !list[i + 1].label) {
          parts.push(list[++i].text);
        }
        body = parts.join(" ");
      }

      if (SPEC_LABEL.test(title) && body.length < 60) {
        dropped.push(`[مواصفة] ${title}: ${body}`);
      } else if (!body && title.length < 4) {
        dropped.push(`[قصير] ${title}`);
      } else {
        kept.push(body ? { title, body } : { title });
      }
      continue;
    }

    // Plain line: a short one ("صانع مكعبات ثلج") is a feature; a long one is
    // usually intro copy restating the title, so it goes to review only.
    if (!u.text) continue;
    const colon = u.text.match(/^([^:：]{2,40})[:：]\s*(.+)$/);
    if (colon && SPEC_LABEL.test(colon[1]) && colon[2].length < 60) {
      dropped.push(`[مواصفة] ${u.text}`);
    } else if (u.tag === "li" || u.text.length <= 90) {
      kept.push({ title: u.text });
    } else {
      dropped.push(`[فقرة] ${u.text}`);
    }
  }

  // Exact duplicate titles happen when the HTML lists a feature twice.
  const seen = new Set();
  const unique = kept.filter((f) => !seen.has(f.title) && seen.add(f.title));
  return { features: unique, dropped };
}

const res = await fetch(
  `${url}/rest/v1/products?select=id,slug,name_ar,description_ar,content_blocks` +
    `&is_active=eq.true&description_ar=not.is.null&order=name_ar`,
  { headers: { apikey: key, Authorization: `Bearer ${key}` } },
);
if (!res.ok) {
  console.error(`Fetch failed: ${res.status} ${await res.text()}`);
  process.exit(1);
}
const rows = await res.json();

const md = [
  "# Legacy description → feature list (review)",
  "",
  `Generated ${new Date().toISOString()}. ${rows.length} products with legacy HTML.`,
  "Nothing has been written. Edit or delete entries in the SQL file before applying.",
  "",
];
const sql = [
  "-- Review legacy-feature-review.md first. Writes content_blocks only;",
  "-- description_ar is left untouched (rollback = set content_blocks back to null).",
  "begin;",
];
let skipped = 0;

for (const row of rows) {
  if (Array.isArray(row.content_blocks) && row.content_blocks.length > 0) {
    skipped++;
    continue;
  }
  const { features, dropped } = toFeatures(row.description_ar ?? "");
  md.push(`## ${row.name_ar}`, "", `\`${row.slug}\``, "");
  if (features.length === 0) {
    md.push("**No features found. Convert by hand.**", "");
  } else {
    md.push("Kept:", "");
    for (const f of features) md.push(`- **${f.title}**${f.body ? ` — ${f.body}` : ""}`);
    md.push("");
  }
  if (dropped.length) {
    md.push("<details><summary>Dropped (" + dropped.length + ")</summary>", "");
    for (const d of dropped) md.push(`- ${d}`);
    md.push("", "</details>", "");
  }
  if (features.length > 0) {
    const blocks = JSON.stringify([{ type: "feature_grid", items: features }]);
    sql.push(
      `update products set content_blocks = $json$${blocks}$json$::jsonb ` +
        `where id = '${row.id}' and content_blocks is null; -- ${row.slug}`,
    );
  }
}
sql.push("commit;", "");

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "legacy-feature-review.md"), md.join("\n"));
writeFileSync(join(outDir, "legacy-feature-blocks.sql"), sql.join("\n"));
console.log(
  `${rows.length} products read, ${skipped} already have content blocks. ` +
    `Wrote ${join(outDir, "legacy-feature-review.md")} and legacy-feature-blocks.sql`,
);
