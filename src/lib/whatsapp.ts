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
