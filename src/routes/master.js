const router = require('express').Router();
const { q } = require('../db');
const { HttpError, wrap, uid, V } = require('../util');
const A = require('../auth');
const M = require('../master');
const { CATEGORIES } = require('../constants');

router.use(A.authenticate);

// GET /api/master - the pick lists (everyone signed in). Admin also gets switched-off items.
router.get('/', wrap(async (req, res) => {
  res.json(await M.grouped({ includeInactive: req.user.role === 'admin' }));
}));

router.use(A.requireRole('admin'));

const parse = (body, { creating }) => {
  const v = new V(body);
  const f = {
    value: v.text('value', 'Name', { required: creating, max: 100 }),
    emoji: v.text('emoji', 'Emoji', { max: 16 }),
  };
  v.done();
  return f;
};

router.post('/', wrap(async (req, res) => {
  const v0 = new V(req.body);
  const category = v0.text('category', 'List', { required: true, max: 30 });
  v0.done();
  if (!CATEGORIES[category]) throw new HttpError(400, 'Unknown list', { category: 'Unknown list' });
  const f = parse(req.body, { creating: true });
  const dup = await q('SELECT id FROM master_items WHERE category = ? AND value = ?', [category, f.value]);
  if (dup.length) throw new HttpError(409, `"${f.value}" is already in this list`, { value: 'Already in the list' });
  const [{ m }] = await q('SELECT COALESCE(MAX(sort_order), 0) AS m FROM master_items WHERE category = ?', [category]);
  const id = uid('m');
  await q('INSERT INTO master_items (id, category, value, emoji, sort_order) VALUES (?,?,?,?,?)', [id, category, f.value, f.emoji, Number(m) + 1]);
  res.status(201).json(M.out((await q('SELECT * FROM master_items WHERE id = ?', [id]))[0]));
}));

// Change the emoji, switch an item on/off, or reorder. (Renaming is not allowed - existing records keep the old
// word. Add the new name and switch the old one off instead.)
router.put('/:id', wrap(async (req, res) => {
  const [row] = await q('SELECT * FROM master_items WHERE id = ?', [req.params.id]);
  if (!row) throw new HttpError(404, 'Item not found');
  const b = req.body || {};
  const emoji = b.emoji !== undefined ? (String(b.emoji).trim().slice(0, 16) || null) : row.emoji;
  const active = b.active !== undefined ? (b.active ? 1 : 0) : row.active;
  const sortOrder = b.sortOrder !== undefined && Number.isFinite(Number(b.sortOrder)) ? Math.trunc(Number(b.sortOrder)) : row.sort_order;
  await q('UPDATE master_items SET emoji = ?, active = ?, sort_order = ? WHERE id = ?', [emoji, active, sortOrder, row.id]);
  res.json(M.out((await q('SELECT * FROM master_items WHERE id = ?', [row.id]))[0]));
}));

router.delete('/:id', wrap(async (req, res) => {
  const [row] = await q('SELECT * FROM master_items WHERE id = ?', [req.params.id]);
  if (!row) throw new HttpError(404, 'Item not found');
  await q('DELETE FROM master_items WHERE id = ?', [row.id]);
  res.json({ ok: true });
}));

module.exports = router;
