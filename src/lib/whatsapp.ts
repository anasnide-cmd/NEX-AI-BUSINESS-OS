/**
 * Sample numbers that older versions filled into storefront settings. They look real, so a
 * store that still has one must be treated as having no WhatsApp number at all.
 */
const PLACEHOLDER_NUMBERS = new Set([
  '60123456789', '60198765432', '601122334455', '60133445566',
  '60177889900', '60166778899', '60144556677'
]);

/** Digits of the store's WhatsApp number, or '' when it isn't set (or is a sample number). */
export function storeWhatsAppDigits(phone: unknown): string {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (digits.length < 8 || PLACEHOLDER_NUMBERS.has(digits)) return '';
  return digits;
}

/**
 * wa.me link to message a customer. Malaysian numbers typed locally ("012-345 6789")
 * get the 60 country code. Returns '' when the number is too short to be real.
 */
export function whatsappLink(phone: unknown, text?: string): string {
  let digits = String(phone || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('0')) digits = `6${digits}`;
  if (digits.length < 9) return '';
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
