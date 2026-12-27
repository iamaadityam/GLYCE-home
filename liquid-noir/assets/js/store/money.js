import { STORE } from './config.js';

// Format an amount in paise as rupees, e.g. 249900 → "₹2,499" and 19950 → "₹199.50".
export const formatMoney = paise =>
  '₹' + (paise / 100).toLocaleString(STORE.locale, { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });
