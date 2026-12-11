// const router = require('express').Router();
// const { q, tx, cq } = require('../db');
// const { HttpError, wrap, uid, V, today, round } = require('../util');
// const A = require('../auth');
// const S = require('../serializers');
// const D = require('../data');
// const { CROPS, GRADES, PAY_MODES } = require('../constants');

// router.use(A.authenticate, A.requireRole('manager', 'admin'));

// const loadGrn = async (run, id) => {
//   const g = (await run('SELECT * FROM grns WHERE id = ?', [id]))[0];
//   if (!g) return null;
//   return S.grnOut(g, await run('SELECT * FROM grn_payments WHERE grn_id = ? ORDER BY date, id', [id]));
// };

// // Managers only work on their own warehouse.
// const canUseWarehouse = (user, warehouseId) => user.role === 'admin' || (user.role === 'manager' && user.warehouse_id === warehouseId);

// // POST /api/grns - receive a crop from a farmer (GRN) and record the first payment.
// // qty is tonnes, rate is INR per kg, so amount = qty * 1000 * rate (computed here, never trusted from the app).
// router.post('/', wrap(async (req, res) => {
//   const v = new V(req.body);
//   const farmerId = v.text('farmerId', 'Farmer', { required: true, max: 40 });
//   const crop = v.oneOf('crop', 'Crop', CROPS, { required: true });
//   const variety = v.text('variety', 'Variety', { max: 80 });
//   const grade = v.oneOf('grade', 'Grade', GRADES, { required: true });
//   const qty = v.num('qty', 'Quantity', { required: true, gt: 0, max: 1000000 });
//   const rate = v.num('rate', 'Rate', { required: true, gt: 0, max: 100000 });
//   const paidIn = v.num('paid', 'Amount paid', { min: 0 });
//   const mode = v.oneOf('mode', 'Mode of payment', PAY_MODES) || 'Cash';
//   const txn = v.text('txn', 'Transaction no.', { max: 100 });
//   const requestId = v.text('requestId', 'Request', { max: 40 });
//   const warehouseId = req.user.role === 'manager' ? req.user.warehouse_id : v.text('warehouseId', 'Warehouse', { required: true, max: 40 });
//   v.done();
//   if (!warehouseId) throw new HttpError(400, 'No warehouse is assigned to your account');

//   const amount = round(qty * 1000 * rate, 2);
//   const paid = paidIn === null ? amount : round(paidIn, 2);
//   if (paid > amount) throw new HttpError(400, 'Amount paid cannot exceed the total', { paid: 'Cannot exceed the total amount' });

//   const id = uid('g');
//   await tx(async (conn) => {
//     const run = (s, p) => cq(conn, s, p);
//     if (!(await D.warehouseById(run, warehouseId))) throw new HttpError(400, 'Warehouse not found');
//     const farmer = await D.farmerById(run, farmerId);
//     if (!farmer) throw new HttpError(400, 'Farmer not found', { farmerId: 'Farmer not found' });

//     if (requestId) {
//       const r = (await run('SELECT * FROM requests WHERE id = ? FOR UPDATE', [requestId]))[0];
//       if (!r || r.warehouse_id !== warehouseId) throw new HttpError(400, 'Sell request not found for this warehouse');
//       if (r.farmer_id !== farmerId) throw new HttpError(400, 'This request belongs to another farmer');
//       if (!['Pending', 'Accepted'].includes(r.status)) throw new HttpError(400, `This request is already ${r.status.toLowerCase()}`);
//       await run(`UPDATE requests SET status = 'Received' WHERE id = ?`, [requestId]);
//     }

//     await run(
//       `INSERT INTO grns (id, warehouse_id, farmer_id, crop, variety, grade, qty, rate, amount, paid, date, received_by, request_id)
//        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
//       [id, warehouseId, farmerId, crop, variety, grade, qty, rate, amount, paid, today(), req.user.id, requestId]
//     );
//     if (paid > 0) await run('INSERT INTO grn_payments (grn_id, date, amount, mode, txn) VALUES (?,?,?,?,?)', [id, today(), paid, mode, txn || '']);
//   });
//   res.status(201).json(await loadGrn(q, id));
// }));

// // POST /api/grns/:id/payments - pay (part of) the balance owed to the farmer
// router.post('/:id/payments', wrap(async (req, res) => {
//   const v = new V(req.body);
//   const amount = v.num('amount', 'Amount', { required: true, gt: 0 });
//   const mode = v.oneOf('mode', 'Mode of payment', PAY_MODES) || 'Cash';
//   const txn = v.text('txn', 'Transaction no.', { max: 100 });
//   v.done();

//   await tx(async (conn) => {
//     const run = (s, p) => cq(conn, s, p);
//     const g = (await run('SELECT * FROM grns WHERE id = ? FOR UPDATE', [req.params.id]))[0]; // row lock: no double payment
//     if (!g) throw new HttpError(404, 'Receipt not found');
//     if (!canUseWarehouse(req.user, g.warehouse_id)) throw new HttpError(403, 'Not allowed');
//     const balance = round(Number(g.amount) - Number(g.paid), 2);
//     if (amount > balance) throw new HttpError(400, `Enter between 1 and ${balance}`, { amount: `Enter between 1 and ${balance}` });
//     await run('INSERT INTO grn_payments (grn_id, date, amount, mode, txn) VALUES (?,?,?,?,?)', [g.id, today(), round(amount, 2), mode, txn || '']);
//     await run('UPDATE grns SET paid = ? WHERE id = ?', [round(Number(g.paid) + amount, 2), g.id]);
//   });
//   res.status(201).json(await loadGrn(q, req.params.id));
// }));

// module.exports = router;


const router = require('express').Router();
const { q, tx, cq } = require('../db');
const { HttpError, wrap, uid, V, today, round } = require('../util');
const A = require('../auth');
const S = require('../serializers');
const D = require('../data');
const M = require('../master');


router.use(A.authenticate, A.requireRole('manager', 'admin'));

const loadGrn = async (run, id) => {
  const g = (await run('SELECT * FROM grns WHERE id = ?', [id]))[0];
  if (!g) return null;
  return S.grnOut(g, await run('SELECT * FROM grn_payments WHERE grn_id = ? ORDER BY date, id', [id]));
};

// Managers only work on their own warehouse.
const canUseWarehouse = (user, warehouseId) => user.role === 'admin' || (user.role === 'manager' && user.warehouse_id === warehouseId);

// POST /api/grns - receive a crop from a farmer (GRN) and record the first payment.
// qty is tonnes, rate is INR per kg, so amount = qty * 1000 * rate (computed here, never trusted from the app).
router.post('/', wrap(async (req, res) => {
  const v = new V(req.body);
  const farmerId = v.text('farmerId', 'Farmer', { required: true, max: 40 });
  const crop = v.oneOf('crop', 'Crop', await M.values('crop'), { required: true });
  const variety = v.text('variety', 'Variety', { max: 80 });
  const grade = v.oneOf('grade', 'Grade', await M.values('grade'), { required: true });
  const qty = v.num('qty', 'Quantity', { required: true, gt: 0, max: 1000000 });
  const rate = v.num('rate', 'Rate', { required: true, gt: 0, max: 100000 });
  const paidIn = v.num('paid', 'Amount paid', { min: 0 });
  const mode = v.oneOf('mode', 'Mode of payment', await M.values('pay_mode')) || 'Cash';
  const txn = v.text('txn', 'Transaction no.', { max: 100 });
  const requestId = v.text('requestId', 'Request', { max: 40 });
  const warehouseId = req.user.role === 'manager' ? req.user.warehouse_id : v.text('warehouseId', 'Warehouse', { required: true, max: 40 });
  v.done();
  if (!warehouseId) throw new HttpError(400, 'No warehouse is assigned to your account');

  const amount = round(qty * 1000 * rate, 2);
  const paid = paidIn === null ? amount : round(paidIn, 2);
  if (paid > amount) throw new HttpError(400, 'Amount paid cannot exceed the total', { paid: 'Cannot exceed the total amount' });

  const id = uid('g');
  await tx(async (conn) => {
    const run = (s, p) => cq(conn, s, p);
    if (!(await D.warehouseById(run, warehouseId))) throw new HttpError(400, 'Warehouse not found');
    const farmer = await D.farmerById(run, farmerId);
    if (!farmer) throw new HttpError(400, 'Farmer not found', { farmerId: 'Farmer not found' });

    if (requestId) {
      const r = (await run('SELECT * FROM requests WHERE id = ? FOR UPDATE', [requestId]))[0];
      if (!r || r.warehouse_id !== warehouseId) throw new HttpError(400, 'Sell request not found for this warehouse');
      if (r.farmer_id !== farmerId) throw new HttpError(400, 'This request belongs to another farmer');
      if (!['Pending', 'Accepted'].includes(r.status)) throw new HttpError(400, `This request is already ${r.status.toLowerCase()}`);
      await run(`UPDATE requests SET status = 'Received' WHERE id = ?`, [requestId]);
    }

    await run(
      `INSERT INTO grns (id, warehouse_id, farmer_id, crop, variety, grade, qty, rate, amount, paid, date, received_by, request_id)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, warehouseId, farmerId, crop, variety, grade, qty, rate, amount, paid, today(), req.user.id, requestId]
    );
    if (paid > 0) await run('INSERT INTO grn_payments (grn_id, date, amount, mode, txn) VALUES (?,?,?,?,?)', [id, today(), paid, mode, txn || '']);
  });
  res.status(201).json(await loadGrn(q, id));
}));

// POST /api/grns/:id/payments - pay (part of) the balance owed to the farmer
router.post('/:id/payments', wrap(async (req, res) => {
  const v = new V(req.body);
  const amount = v.num('amount', 'Amount', { required: true, gt: 0 });
  const mode = v.oneOf('mode', 'Mode of payment', await M.values('pay_mode')) || 'Cash';
  const txn = v.text('txn', 'Transaction no.', { max: 100 });
  v.done();

  await tx(async (conn) => {
    const run = (s, p) => cq(conn, s, p);
    const g = (await run('SELECT * FROM grns WHERE id = ? FOR UPDATE', [req.params.id]))[0]; // row lock: no double payment
    if (!g) throw new HttpError(404, 'Receipt not found');
    if (!canUseWarehouse(req.user, g.warehouse_id)) throw new HttpError(403, 'Not allowed');
    const balance = round(Number(g.amount) - Number(g.paid), 2);
    if (amount > balance) throw new HttpError(400, `Enter between 1 and ${balance}`, { amount: `Enter between 1 and ${balance}` });
    await run('INSERT INTO grn_payments (grn_id, date, amount, mode, txn) VALUES (?,?,?,?,?)', [g.id, today(), round(amount, 2), mode, txn || '']);
    await run('UPDATE grns SET paid = ? WHERE id = ?', [round(Number(g.paid) + amount, 2), g.id]);
  });
  res.status(201).json(await loadGrn(q, req.params.id));
}));

module.exports = router;

