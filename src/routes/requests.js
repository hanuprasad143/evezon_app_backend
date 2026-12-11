// const router = require('express').Router();
// const { q } = require('../db');
// const { HttpError, wrap, uid, V } = require('../util');
// const A = require('../auth');
// const S = require('../serializers');
// const D = require('../data');
// const { CROPS } = require('../constants');

// router.use(A.authenticate);

// // POST /api/requests - farmer asks a warehouse to take their crop
// router.post('/', A.requireRole('farmer'), wrap(async (req, res) => {
//   const v = new V(req.body);
//   const crop = v.oneOf('crop', 'Crop', CROPS, { required: true });
//   const qty = v.num('qty', 'Quantity', { required: true, gt: 0, max: 1000000 });
//   const warehouseId = v.text('warehouseId', 'Warehouse', { required: true, max: 40 });
//   const date = v.date('date', 'Expected arrival date', { required: true });
//   const note = v.text('note', 'Note', { max: 500 });
//   v.done();
//   if (!(await D.warehouseById(q, warehouseId))) throw new HttpError(400, 'Warehouse not found', { warehouseId: 'Warehouse not found' });
//   const id = uid('r');
//   await q(`INSERT INTO requests (id, farmer_id, crop, qty, warehouse_id, date, note, status) VALUES (?,?,?,?,?,?,?, 'Pending')`,
//     [id, req.user.id, crop, qty, warehouseId, date, note]);
//   res.status(201).json(S.requestOut((await q('SELECT * FROM requests WHERE id = ?', [id]))[0]));
// }));

// // PUT /api/requests/:id { status: 'Accepted' | 'Rejected' } - warehouse manager answers a request.
// // ('Received' is set automatically when the crop is received through POST /api/grns.)
// router.put('/:id', A.requireRole('manager', 'admin'), wrap(async (req, res) => {
//   const v = new V(req.body);
//   const status = v.oneOf('status', 'Status', ['Accepted', 'Rejected'], { required: true });
//   v.done();
//   const r = (await q('SELECT * FROM requests WHERE id = ?', [req.params.id]))[0];
//   if (!r) throw new HttpError(404, 'Request not found');
//   if (req.user.role === 'manager' && req.user.warehouse_id !== r.warehouse_id) throw new HttpError(403, 'Not allowed');
//   if (!['Pending', 'Accepted'].includes(r.status)) throw new HttpError(400, `This request is already ${r.status.toLowerCase()}`);
//   await q('UPDATE requests SET status = ? WHERE id = ?', [status, r.id]);
//   res.json(S.requestOut((await q('SELECT * FROM requests WHERE id = ?', [r.id]))[0]));
// }));

// module.exports = router;


const router = require('express').Router();
const { q } = require('../db');
const { HttpError, wrap, uid, V } = require('../util');
const A = require('../auth');
const S = require('../serializers');
const D = require('../data');
const M = require('../master');


router.use(A.authenticate);

// POST /api/requests - farmer asks a warehouse to take their crop
router.post('/', A.requireRole('farmer'), wrap(async (req, res) => {
  const v = new V(req.body);
  const crop = v.oneOf('crop', 'Crop', await M.values('crop'), { required: true });
  const qty = v.num('qty', 'Quantity', { required: true, gt: 0, max: 1000000 });
  const warehouseId = v.text('warehouseId', 'Warehouse', { required: true, max: 40 });
  const date = v.date('date', 'Expected arrival date', { required: true });
  const note = v.text('note', 'Note', { max: 500 });
  v.done();
  if (!(await D.warehouseById(q, warehouseId))) throw new HttpError(400, 'Warehouse not found', { warehouseId: 'Warehouse not found' });
  const id = uid('r');
  await q(`INSERT INTO requests (id, farmer_id, crop, qty, warehouse_id, date, note, status) VALUES (?,?,?,?,?,?,?, 'Pending')`,
    [id, req.user.id, crop, qty, warehouseId, date, note]);
  res.status(201).json(S.requestOut((await q('SELECT * FROM requests WHERE id = ?', [id]))[0]));
}));

// PUT /api/requests/:id { status: 'Accepted' | 'Rejected' } - warehouse manager answers a request.
// ('Received' is set automatically when the crop is received through POST /api/grns.)
router.put('/:id', A.requireRole('manager', 'admin'), wrap(async (req, res) => {
  const v = new V(req.body);
  const status = v.oneOf('status', 'Status', ['Accepted', 'Rejected'], { required: true });
  v.done();
  const r = (await q('SELECT * FROM requests WHERE id = ?', [req.params.id]))[0];
  if (!r) throw new HttpError(404, 'Request not found');
  if (req.user.role === 'manager' && req.user.warehouse_id !== r.warehouse_id) throw new HttpError(403, 'Not allowed');
  if (!['Pending', 'Accepted'].includes(r.status)) throw new HttpError(400, `This request is already ${r.status.toLowerCase()}`);
  await q('UPDATE requests SET status = ? WHERE id = ?', [status, r.id]);
  res.json(S.requestOut((await q('SELECT * FROM requests WHERE id = ?', [r.id]))[0]));
}));

module.exports = router;

