import { describe, expect, it } from "vitest";
import { toPublicProduct, toPublicProducts } from "./public-product";

describe("toPublicProduct", () => {
  it("removes the cost price and the search vector, keeping everything else", () => {
    const row = { id: "1", price: 23600, buying_price: 22200, fts: "'ثلاج':1", sales_count: 4 };
    expect(toPublicProduct(row)).toEqual({ id: "1", price: 23600, sales_count: 4 });
  });

  it("does not mutate the row it was given", () => {
    const row = { id: "1", buying_price: 10 };
    toPublicProduct(row);
    expect(row.buying_price).toBe(10);
  });

  it("maps a list and treats null as empty", () => {
    expect(toPublicProducts([{ id: "a", buying_price: 1 }])).toEqual([{ id: "a" }]);
    expect(toPublicProducts(null)).toEqual([]);
  });
});

describe("PUBLIC_PRODUCT_COLUMNS", () => {
  const columns = (list: string) => list.split(",").map((c) => c.trim()).filter(Boolean);

  it("never names the cost price or the search vector", async () => {
    const { PUBLIC_PRODUCT_COLUMNS } = await import("./public-product");
    expect(columns(PUBLIC_PRODUCT_COLUMNS)).not.toContain("buying_price");
    expect(columns(PUBLIC_PRODUCT_COLUMNS)).not.toContain("fts");
  });

  /*
   * Neither `anon` nor `authenticated` may read the cost (migrations
   * 20261205090000 and 20261228090000). Each role's latest column grant must
   * equal PUBLIC_PRODUCT_COLUMNS plus `fts`, which search_products filters on.
   */
  it.each(["anon", "authenticated"])(
    "matches the columns the latest migration grants to %s (plus fts)",
    async (role) => {
      const { readFileSync, readdirSync } = await import("node:fs");
      const { join } = await import("node:path");
      const { PUBLIC_PRODUCT_COLUMNS } = await import("./public-product");
      const dir = join(process.cwd(), "supabase/migrations");
      const pattern = new RegExp(
        `grant select \\(([^)]*)\\) on table public\\.products to ${role}\\b`,
        "gi",
      );
      const grants = readdirSync(dir)
        .sort()
        .map((file) => readFileSync(join(dir, file), "utf8"))
        .flatMap((sql) => [...sql.matchAll(pattern)]);
      expect(grants.length).toBeGreaterThan(0);
      const granted = columns(grants.at(-1)![1].replace(/\s+/g, " "));
      expect(granted).not.toContain("buying_price");
      expect([...granted].sort()).toEqual([...columns(PUBLIC_PRODUCT_COLUMNS), "fts"].sort());
    },
  );
});
