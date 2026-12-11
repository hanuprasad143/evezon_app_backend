const router = require('express').Router();
const { q, tx, cq } = require('../db');
const { HttpError, wrap, uid, V, PHONE } = require('../util');
const A = require('../auth');
const S = require('../serializers');

async function phoneTaken(run, phone) {
  return (await run('SELECT id FROM users WHERE phone = ?', [phone])).length > 0;
}

// Shared by self sign-up and "officer registers a farmer".
async function createFarmer(body, { officerId, enrolledBy, requirePassword, forcedPassword }) {
  const v = new V(body);
  const name = v.text('name', 'Full name', { required: true, max: 120 });
  const phone = v.text('phone', 'Mobile number', { required: true, max: 10, pattern: PHONE, patternMsg: 'Enter a 10-digit mobile number' });
  const village = v.text('village', 'Village', { required: true, max: 120 });
  const district = v.text('district', 'District', { required: true, max: 100 });
  const state = v.text('state', 'State', { max: 60 });
  const address = v.text('address', 'Address', { max: 255 });
  const aadhaar = v.text('aadhaar', 'Aadhaar number', { max: 20, pattern: /^\d+$/, patternMsg: 'Digits only' });
  const bankName = v.text('bankName', 'Bank name', { max: 100 });
  const accountNo = v.text('accountNo', 'Account number', { max: 30, pattern: /^\d+$/, patternMsg: 'Digits only' });
  const ifsc = v.text('ifsc', 'IFSC code', { max: 20 });
  let password = forcedPassword;
  if (requirePassword) {
    password = v.text('password', 'Password', { required: true, max: 72 });
    if (password && password.length < 4) v.fail('password', 'Minimum 4 characters');
  }
  v.done();
  if (await phoneTaken(q, phone)) throw new HttpError(409, 'This mobile is already registered', { phone: 'This mobile is already registered' });

  const id = uid('u');
  const hash = await A.hashPassword(password);
  await q(
    `INSERT INTO users (id, role, name, phone, password_hash, village, district, state, address, aadhaar, bank_name, account_no, ifsc, officer_id, enrolled_by)
     VALUES (?, 'farmer', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, name, phone, hash, village, district, state, address, aadhaar, bankName, accountNo, ifsc, officerId, enrolledBy]
  );
  return (await q('SELECT * FROM users WHERE id = ?', [id]))[0];
}

// POST /api/users/farmers - field officer / admin registers a farmer. Initial password = last 6 digits of the mobile.
router.post('/farmers', A.authenticate, A.requireRole('officer', 'admin'), wrap(async (req, res) => {
  const phone = String((req.body || {}).phone || '');
  const user = await createFarmer(req.body, {
    officerId: req.user.role === 'officer' ? req.user.id : null,
    enrolledBy: req.user.id,
    forcedPassword: phone.slice(-6),
  });
  res.status(201).json(S.userOut(user));
}));

// POST /api/users/staff - admin creates a field officer or warehouse manager login
router.post('/staff', A.authenticate, A.requireRole('admin'), wrap(async (req, res) => {
  const v = new V(req.body);
  const role = v.oneOf('role', 'Role', ['officer', 'manager'], { required: true });
  const name = v.text('name', 'Full name', { required: true, max: 120 });
  const phone = v.text('phone', 'Mobile number', { required: true, max: 10, pattern: PHONE, patternMsg: 'Enter a 10-digit mobile number' });
  const password = v.text('password', 'Password', { required: true, max: 72 });
  if (password && password.length < 4) v.fail('password', 'Minimum 4 characters');
  const district = v.text('district', 'District', { required: true, max: 100 });
  const warehouseId = role === 'manager' ? v.text('warehouseId', 'Warehouse', { required: true, max: 40 }) : null;
  v.done();

  const hash = await A.hashPassword(password);
  const id = uid('u');
  await tx(async (conn) => {
    const run = (s, p) => cq(conn, s, p);
    if (await phoneTaken(run, phone)) throw new HttpError(409, 'Mobile already in use', { phone: 'Mobile already in use' });
    if (role === 'manager') {
      const w = (await run('SELECT id FROM warehouses WHERE id = ? FOR UPDATE', [warehouseId]))[0];
      if (!w) throw new HttpError(400, 'Warehouse not found', { warehouseId: 'Warehouse not found' });
      const existing = await run(`SELECT id FROM users WHERE role = 'manager' AND warehouse_id = ?`, [warehouseId]);
      if (existing.length) throw new HttpError(409, 'This warehouse already has a manager', { warehouseId: 'This warehouse already has a manager' });
    }
    await run(
      `INSERT INTO users (id, role, name, phone, password_hash, district, warehouse_id, enrolled_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, role, name, phone, hash, district, warehouseId, req.user.id]
    );
  });
  res.status(201).json(S.userOut((await q('SELECT * FROM users WHERE id = ?', [id]))[0]));
}));

module.exports = router;
module.exports.createFarmer = createFarmer;
