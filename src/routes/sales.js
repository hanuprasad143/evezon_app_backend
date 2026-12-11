// const router = require('express').Router();
// const { q, tx, cq } = require('../db');
// const { HttpError, wrap, uid, V, today, round } = require('../util');
// const A = require('../auth');
// const S = require('../serializers');
// const D = require('../data');
// const { CROPS, COMPANIES, SALE_STATUS, PAY_STATUS } = require('../constants');

// router.use(A.authenticate, A.requireRole('manager', 'admin'));

// const canUseWarehouse = (user, warehouseId) => user.role === 'admin' || (user.role === 'manager' && user.warehouse_id === warehouseId);

// // POST /api/sales - sell stock to a company. Stock is checked under a warehouse lock so two orders can't oversell.
// router.post('/', wrap(async (req, res) => {
//   const v = new V(req.body);
//   const company = v.oneOf('company', 'Company', COMPANIES, { required: true });
//   const crop = v.oneOf('crop', 'Crop', CROPS, { required: true });
//   const qty = v.num('qty', 'Quantity', { required: true, gt: 0, max: 1000000 });
//   const rate = v.num('rate', 'Rate', { required: true, gt: 0, max: 100000 });
//   const vehicle = v.text('vehicle', 'Vehicle number', { max: 30 });
//   const date = v.date('date', 'Dispatch date') || today();
//   const warehouseId = req.user.role === 'manager' ? req.user.warehouse_id : v.text('warehouseId', 'Warehouse', { required: true, max: 40 });
//   v.done();
//   if (!warehouseId) throw new HttpError(400, 'No warehouse is assigned to your account');

//   const id = uid('s');
//   await tx(async (conn) => {
//     const run = (s, p) => cq(conn, s, p);
//     const w = (await run('SELECT id FROM warehouses WHERE id = ? FOR UPDATE', [warehouseId]))[0];
//     if (!w) throw new HttpError(400, 'Warehouse not found');
//     const avail = await D.stockQty(run, warehouseId, crop);
//     if (qty > avail) throw new HttpError(400, `Only ${avail} t available`, { qty: `Only ${avail} t available` });
//     await run(
//       `INSERT INTO sales (id, warehouse_id, company, crop, qty, rate, amount, vehicle, date, status, payment_status)
//        VALUES (?,?,?,?,?,?,?,?,?, 'Confirmed', 'Unpaid')`,
//       [id, warehouseId, company, crop, qty, rate, round(qty * 1000 * rate, 2), vehicle || '', date]
//     );
//   });
//   res.status(201).json(S.saleOut((await q('SELECT * FROM sales WHERE id = ?', [id]))[0]));
// }));

// // PUT /api/sales/:id - update order status / payment status / vehicle
// router.put('/:id', wrap(async (req, res) => {
//   const v = new V(req.body);
//   const status = v.oneOf('status', 'Order status', SALE_STATUS, { required: true });
//   const paymentStatus = v.oneOf('paymentStatus', 'Payment status', PAY_STATUS, { required: true });
//   const vehicle = v.text('vehicle', 'Vehicle number', { max: 30 });
//   v.done();

//   await tx(async (conn) => {
//     const run = (s, p) => cq(conn, s, p);
//     await run('SELECT id FROM warehouses WHERE id = (SELECT warehouse_id FROM sales WHERE id = ?) FOR UPDATE', [req.params.id]);
//     const sl = (await run('SELECT * FROM sales WHERE id = ? FOR UPDATE', [req.params.id]))[0];
//     if (!sl) throw new HttpError(404, 'Order not found');
//     if (!canUseWarehouse(req.user, sl.warehouse_id)) throw new HttpError(403, 'Not allowed');
//     if (sl.status === 'Cancelled' && status !== 'Cancelled') {
//       const avail = await D.stockQty(run, sl.warehouse_id, sl.crop); // cancelled orders don't count against stock
//       if (Number(sl.qty) > avail) throw new HttpError(400, `Cannot re-open: only ${avail} t in stock`, { status: `Only ${avail} t in stock` });
//     }
//     await run('UPDATE sales SET status = ?, payment_status = ?, vehicle = ? WHERE id = ?', [status, paymentStatus, vehicle === null ? sl.vehicle : vehicle, sl.id]);
//   });
//   res.json(S.saleOut((await q('SELECT * FROM sales WHERE id = ?', [req.params.id]))[0]));
// }));

// module.exports = router;


const router = require('express').Router();
const { q, tx, cq } = require('../db');
const { HttpError, wrap, uid, V, today, round } = require('../util');
const A = require('../auth');
const S = require('../serializers');
const D = require('../data');
const { SALE_STATUS, PAY_STATUS } = require('../constants');
const M = require('../master');

router.use(A.authenticate, A.requireRole('manager', 'admin'));

const canUseWarehouse = (user, warehouseId) => user.role === 'admin' || (user.role === 'manager' && user.warehouse_id === warehouseId);

// POST /api/sales - sell stock to a company. Stock is checked under a warehouse lock so two orders can't oversell.
router.post('/', wrap(async (req, res) => {
  const v = new V(req.body);
  const company = v.oneOf('company', 'Company', await M.values('company'), { required: true });
  const crop = v.oneOf('crop', 'Crop', await M.values('crop'), { required: true });
  const qty = v.num('qty', 'Quantity', { required: true, gt: 0, max: 1000000 });
  const rate = v.num('rate', 'Rate', { required: true, gt: 0, max: 100000 });
  const vehicle = v.text('vehicle', 'Vehicle number', { max: 30 });
  const date = v.date('date', 'Dispatch date') || today();
  const warehouseId = req.user.role === 'manager' ? req.user.warehouse_id : v.text('warehouseId', 'Warehouse', { required: true, max: 40 });
  v.done();
  if (!warehouseId) throw new HttpError(400, 'No warehouse is assigned to your account');

  const id = uid('s');
  await tx(async (conn) => {
    const run = (s, p) => cq(conn, s, p);
    const w = (await run('SELECT id FROM warehouses WHERE id = ? FOR UPDATE', [warehouseId]))[0];
    if (!w) throw new HttpError(400, 'Warehouse not found');
    const avail = await D.stockQty(run, warehouseId, crop);
    if (qty > avail) throw new HttpError(400, `Only ${avail} t available`, { qty: `Only ${avail} t available` });
    await run(
      `INSERT INTO sales (id, warehouse_id, company, crop, qty, rate, amount, vehicle, date, status, payment_status)
       VALUES (?,?,?,?,?,?,?,?,?, 'Confirmed', 'Unpaid')`,
      [id, warehouseId, company, crop, qty, rate, round(qty * 1000 * rate, 2), vehicle || '', date]
    );
  });
  res.status(201).json(S.saleOut((await q('SELECT * FROM sales WHERE id = ?', [id]))[0]));
}));

// PUT /api/sales/:id - update order status / payment status / vehicle
router.put('/:id', wrap(async (req, res) => {
  const v = new V(req.body);
  const status = v.oneOf('status', 'Order status', SALE_STATUS, { required: true });
  const paymentStatus = v.oneOf('paymentStatus', 'Payment status', PAY_STATUS, { required: true });
  const vehicle = v.text('vehicle', 'Vehicle number', { max: 30 });
  v.done();

  await tx(async (conn) => {
    const run = (s, p) => cq(conn, s, p);
    await run('SELECT id FROM warehouses WHERE id = (SELECT warehouse_id FROM sales WHERE id = ?) FOR UPDATE', [req.params.id]);
    const sl = (await run('SELECT * FROM sales WHERE id = ? FOR UPDATE', [req.params.id]))[0];
    if (!sl) throw new HttpError(404, 'Order not found');
    if (!canUseWarehouse(req.user, sl.warehouse_id)) throw new HttpError(403, 'Not allowed');
    if (sl.status === 'Cancelled' && status !== 'Cancelled') {
      const avail = await D.stockQty(run, sl.warehouse_id, sl.crop); // cancelled orders don't count against stock
      if (Number(sl.qty) > avail) throw new HttpError(400, `Cannot re-open: only ${avail} t in stock`, { status: `Only ${avail} t in stock` });
    }
    await run('UPDATE sales SET status = ?, payment_status = ?, vehicle = ? WHERE id = ?', [status, paymentStatus, vehicle === null ? sl.vehicle : vehicle, sl.id]);
  });
  res.json(S.saleOut((await q('SELECT * FROM sales WHERE id = ?', [req.params.id]))[0]));
}));

module.exports = router;

