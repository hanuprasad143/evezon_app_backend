// Admin-editable pick lists, stored in the master_items table.
const { q } = require('./db');
const { uid } = require('./util');
const { CATEGORIES } = require('./constants');

// Fill any empty list with its defaults (first run, or a database created before this feature).
async function ensureDefaults() {
  for (const [cat, def] of Object.entries(CATEGORIES)) {
    const [{ n }] = await q('SELECT COUNT(*) AS n FROM master_items WHERE category = ?', [cat]);
    if (Number(n) > 0) continue;
    let i = 0;
    for (const d of def.defaults) {
      const [value, emoji] = Array.isArray(d) ? d : [d, null];
      i += 1;
      await q('INSERT IGNORE INTO master_items (id, category, value, emoji, sort_order) VALUES (?,?,?,?,?)', [uid('m'), cat, value, emoji, i]);
    }
  }
}

// Active values of one list, e.g. values('crop') -> ['Tomato', ...]. Used to validate what the app sends.
async function values(category) {
  const rows = await q('SELECT value FROM master_items WHERE category = ? AND active = 1 ORDER BY sort_order, value', [category]);
  return rows.map((r) => r.value);
}

const out = (r) => ({ id: r.id, category: r.category, value: r.value, emoji: r.emoji || null, active: !!r.active, sortOrder: r.sort_order });

// Everything, grouped by category: { crop: [{id, value, emoji, active}], ... }
async function grouped({ includeInactive = false } = {}) {
  const rows = await q(`SELECT * FROM master_items ${includeInactive ? '' : 'WHERE active = 1'} ORDER BY category, sort_order, value`);
  const m = {};
  Object.keys(CATEGORIES).forEach((c) => { m[c] = []; });
  rows.forEach((r) => { (m[r.category] = m[r.category] || []).push(out(r)); });
  return m;
}

module.exports = { ensureDefaults, values, grouped, out };
