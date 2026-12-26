import { STORE } from './config.js';

// Format an amount in paise as rupees, e.g. 249900 → "₹2,499".
export const formatMoney = paise =>
  '₹' + (paise / 100).toLocaleString(STORE.locale, { maximumFractionDigits: paise % 100 ? 2 : 0 });
