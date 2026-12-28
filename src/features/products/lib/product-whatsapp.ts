/**
 * WhatsApp hand-off from the product page.
 *
 * WhatsApp is the shop's real sales channel (PRODUCT.md: "talking to the shop
 * on WhatsApp"), so the buy box offers it next to "أضف للسلة", and it becomes
 * the primary action when the product is out of stock instead of a dead,
 * disabled button.
 *
 * The message is prefilled with the product name, model and URL, so staff
 * know which appliance the customer means without a round of questions.
 *
 * Import-free so it unit-tests with no mocks.
 */

/**
 * The number published on the contact page and in the footer. Used when
 * `app_settings.contact_whatsapp_number` is blank, which it is today.
 */
export const SHOP_WHATSAPP_FALLBACK = "201031722719";

/** Egyptian numbers are stored in local form (`010…`); wa.me wants `2010…`. */
export function toWhatsappDigits(raw: string | null | undefined): string {
  let digits = (raw ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = `2${digits}`;
  return digits;
}

export function buildProductWhatsappLink({
  number,
  name,
  sku,
  url,
  inStock,
}: {
  number: string | null | undefined;
  name: string;
  sku?: string | null;
  url: string;
  inStock: boolean;
}): string {
  const digits = toWhatsappDigits(number) || SHOP_WHATSAPP_FALLBACK;
  const model = sku?.trim() ? ` (${sku.trim()})` : "";
  const opener = inStock
    ? "مرحباً، عندي سؤال عن"
    : "مرحباً، أريد أن أعرف موعد توفر";
  const text = `${opener} ${name.trim()}${model}\n${url}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
