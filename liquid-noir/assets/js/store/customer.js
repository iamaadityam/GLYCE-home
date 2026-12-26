// The delivery details: what counts as filled in properly. The checkout checks them as they are typed, and the server
// (api/_lib/shop.mjs) checks them again with the same rules.
export const digits = v => v.replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '');
const between = (v, min, max) => v.trim().length >= min && v.trim().length <= max;

// Each rule gives true, or what to tell the shopper
export const RULES = {
  name: v => between(v, 2, 100) || 'Enter your full name.',
  phone: v => /^[6-9]\d{9}$/.test(digits(v)) || 'Enter a 10-digit mobile number.',
  email: v => !v.trim() ? 'Enter your email address.' : (v.trim().length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) || 'Check your email address.',
  address: v => v.trim().length > 250 ? 'Keep the address under 250 characters.' : v.trim().length >= 6 || 'Enter your house, street and area.',
  city: v => between(v, 2, 80) || 'Enter your city.',
  pin: v => /^[1-9]\d{5}$/.test(v.trim()) || 'Enter a 6-digit PIN code.',
  state: v => between(v, 1, 60) || 'Choose your state.',
};

// Tidies what was typed: strings only, no stray spaces, line breaks or emoji, and the phone number as its 10 digits
export function cleanCustomer(raw) {
  const c = {};
  for (const key in RULES) c[key] = String((raw && raw[key]) ?? '').replace(/[\u{10000}-\u{10FFFF}]/gu, '').replace(/\s+/g, ' ').trim();
  c.phone = digits(c.phone);
  return c;
}
export function problemWith(customer) {
  for (const key in RULES) { const r = RULES[key](customer[key]); if (r !== true) return r; }
  return '';
}
