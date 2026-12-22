import { STORE } from './config.js';

// Format an amount in paise as rupees, e.g. 209900 → "₹2,099".
export const formatMoney = paise =>
  '₹' + (paise / 100).toLocaleString(STORE.locale, { maximumFractionDigits: paise % 100 ? 2 : 0 });
