/**
 * Arabic number agreement for the low-stock note.
 *
 * "باقي 1 قطع فقط" is ungrammatical: Arabic counts take the singular for one,
 * the dual for two, the plural for three to ten and the singular again from
 * eleven. Import-free so it unit-tests with no mocks.
 */
export function lowStockLabel(count: number): string {
  if (count <= 1) return "باقي قطعة واحدة فقط";
  if (count === 2) return "باقي قطعتان فقط";
  if (count <= 10) return `باقي ${count} قطع فقط`;
  return `باقي ${count} قطعة فقط`;
}
