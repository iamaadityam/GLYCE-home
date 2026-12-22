// The bag. Holds product ids and quantities only; prices always come from the catalog (and, at checkout, the server).
// Kept in localStorage so the bag survives a reload.
import { STORE } from './config.js';
import { product } from './catalog.js';

const KEY = 'glyce.cart.v1';
let items = load();
const listeners = new Set();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter(i => product(i.id) && i.qty > 0) : [];
  } catch { return []; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* storage off: keep the bag in memory */ }
  listeners.forEach(fn => fn());
}
const clamp = q => Math.max(0, Math.min(STORE.maxQty, Math.floor(q) || 0));

export const cart = {
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  add(id, qty = 1) {
    if (!product(id)) return;
    const it = items.find(i => i.id === id);
    if (it) it.qty = clamp(it.qty + qty); else items.push({ id, qty: clamp(qty) });
    save();
  },
  setQty(id, qty) {
    const q = clamp(qty);
    items = q ? items.map(i => (i.id === id ? { ...i, qty: q } : i)) : items.filter(i => i.id !== id);
    save();
  },
  remove(id) { items = items.filter(i => i.id !== id); save(); },
  clear() { items = []; save(); },

  // What gets sent to the server: ids and quantities, never prices.
  items: () => items.map(i => ({ id: i.id, qty: i.qty })),
  // What the bag shows: each line with its product and line total.
  lines: () => items.map(i => { const p = product(i.id); return { ...i, product: p, total: p.price * i.qty }; }),
  count: () => items.reduce((n, i) => n + i.qty, 0),
  total: () => items.reduce((n, i) => n + product(i.id).price * i.qty, 0),
};
