import { describe, expect, it } from "vitest";
import { lowStockLabel } from "./stock-copy";

describe("lowStockLabel", () => {
  it("uses the singular for one piece", () => {
    expect(lowStockLabel(1)).toBe("باقي قطعة واحدة فقط");
  });

  it("uses the dual for two pieces", () => {
    expect(lowStockLabel(2)).toBe("باقي قطعتان فقط");
  });

  it("uses the plural from three to ten", () => {
    expect(lowStockLabel(3)).toBe("باقي 3 قطع فقط");
    expect(lowStockLabel(10)).toBe("باقي 10 قطع فقط");
  });

  it("returns to the singular from eleven", () => {
    expect(lowStockLabel(11)).toBe("باقي 11 قطعة فقط");
  });
});
