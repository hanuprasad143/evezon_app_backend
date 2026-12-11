// npm run seed          -> demo data (same people/farms/crops as the old in-app sample data)
// npm run seed:admin    -> only one admin login, from ADMIN_EMAIL / ADMIN_PHONE / ADMIN_PASSWORD in .env
// Add --force to wipe all existing data first.
const bcrypt = require('bcryptjs');
const { pool, q } = require('../src/db');
const { uid } = require('../src/util');

const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const ADMIN_ONLY = args.includes('--admin-only');

// created_at values: first listed row is the newest (the app lists newest first)
const base = Date.now();
const ts = (i) => new Date(base - i * 1000).toISOString().replace('T', ' ').replace('Z', '');

async function wipe() {
  await q('SET FOREIGN_KEY_CHECKS = 0');
  for (const t of ['media', 'grn_payments', 'grns', 'sales', 'requests', 'crop_updates', 'crops', 'farms', 'users', 'warehouses']) await q(`TRUNCATE TABLE ${t}`);
  await q('SET FOREIGN_KEY_CHECKS = 1');
}

async function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const phone = (process.env.ADMIN_PHONE || '').trim();
  const pw = process.env.ADMIN_PASSWORD || '';
  if (!email || !/^\d{10}$/.test(phone) || pw.length < 8) throw new Error('Set ADMIN_EMAIL, a 10-digit ADMIN_PHONE and an ADMIN_PASSWORD of 8+ characters in .env');
  await q(`INSERT INTO users (id, role, name, email, phone, password_hash) VALUES (?, 'admin', 'Evezon Admin', ?, ?, ?)`, [uid('u'), email, phone, await bcrypt.hash(pw, 10)]);
  console.log(`Admin created: ${email}`);
}

async function seedDemo() {
  const h = (pw) => bcrypt.hashSync(pw, 10);
  const warehouses = [
    ['w-vzg', 'Visakhapatnam Warehouse', 'Visakhapatnam', 'Andhra Pradesh', 10000, 'Gajuwaka, Visakhapatnam'],
    ['w-vzm', 'Vizianagaram Warehouse', 'Vizianagaram', 'Andhra Pradesh', 6000, 'Market Yard, Vizianagaram'],
    ['w-srk', 'Srikakulam Warehouse', 'Srikakulam', 'Andhra Pradesh', 4000, 'Amadalavalasa'],
  ];
  for (const [i, w] of warehouses.entries()) {
    await q('INSERT INTO warehouses (id, name, district, state, capacity, address, created_at) VALUES (?,?,?,?,?,?,?)', [...w, ts(-i)]);
  }

  const users = [
    // id, role, name, email, phone, password, village, district, state, address, bank, acct, ifsc, officer, warehouse
    ['u-admin', 'admin', 'Evezon Admin', 'admin@evezon.in', '9000000001', 'evezon123'],
    ['u-off1', 'officer', 'Srinivas Rao', null, '9000000011', 'officer123', null, 'Vizianagaram'],
    ['u-off2', 'officer', 'Divya K', null, '9000000012', 'officer123', null, 'Visakhapatnam'],
    ['u-mgr1', 'manager', 'Kiran Varma', null, '9000000021', 'manager123', null, 'Visakhapatnam', null, null, null, null, null, null, 'w-vzg'],
    ['u-mgr2', 'manager', 'Prasad Reddy', null, '9000000022', 'manager123', null, 'Vizianagaram', null, null, null, null, null, null, 'w-vzm'],
    ['u-f1', 'farmer', 'Ramesh Naidu', null, '9876500001', 'farmer123', 'Gajapathinagaram', 'Vizianagaram', 'Andhra Pradesh', 'Gajapathinagaram, Vizianagaram', 'SBI', '30012345678', 'SBIN0000123', 'u-off1'],
    ['u-f2', 'farmer', 'Lakshmi Devi', null, '9876500002', 'farmer123', 'Anakapalli', 'Visakhapatnam', 'Andhra Pradesh', 'Anakapalli', null, null, null, 'u-off2'],
    ['u-f3', 'farmer', 'Suresh Kumar', null, '9876500003', 'farmer123', 'Bobbili', 'Vizianagaram', 'Andhra Pradesh', 'Bobbili', null, null, null, 'u-off1'],
    ['u-f4', 'farmer', 'Venkat Rao', null, '9876500004', 'farmer123', 'Chodavaram', 'Visakhapatnam', 'Andhra Pradesh', 'Chodavaram', null, null, null, 'u-off2'],
  ];
  for (const [i, u] of users.entries()) {
    const [id, role, name, email, phone, pw, village = null, district = null, state = null, address = null, bank = null, acct = null, ifsc = null, officer = null, wh = null] = u;
    await q(
      `INSERT INTO users (id, role, name, email, phone, password_hash, village, district, state, address, bank_name, account_no, ifsc, officer_id, warehouse_id, enrolled_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, role, name, email, phone, h(pw), village, district, state, address, bank, acct, ifsc, officer, wh, role === 'farmer' ? officer : null, ts(i)]
    );
  }

  const farms = [
    ['fm-1', 'u-f1', 'Ramesh – North Plot', 6, 'Gajapathinagaram', 'Red soil', 'Drip', '18.1066', '83.3950'],
    ['fm-2', 'u-f1', 'Ramesh – River Field', 4, 'Gajapathinagaram', 'Alluvial', 'Canal', null, null],
    ['fm-3', 'u-f2', 'Lakshmi Farm', 5, 'Anakapalli', 'Sandy loam', 'Borewell', null, null],
    ['fm-4', 'u-f3', 'Suresh Farm', 8, 'Bobbili', 'Black soil', 'Drip', null, null],
    ['fm-5', 'u-f4', 'Venkat Orchard', 10, 'Chodavaram', 'Red soil', 'Drip', null, null],
  ];
  for (const [i, f] of farms.entries()) {
    await q('INSERT INTO farms (id, farmer_id, name, area_acres, village, soil, irrigation, lat, lng, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', [...f, ts(i)]);
  }

  // id, farm, farmer, crop, variety, acres, sowing, harvest, qty, status, [[date, status, note, by], ...]
  const crops = [
    ['c-1', 'fm-1', 'u-f1', 'Tomato', 'Hybrid', 6, '2026-09-20', '2026-12-25', 90, 'Harvest Ready', [['2026-09-20', 'Sowing', 'Crop registered', 'Srinivas Rao'], ['2026-11-05', 'Growing', 'Healthy growth', 'Srinivas Rao'], ['2026-12-05', 'Harvest Ready', 'Fruits ready for picking', 'Srinivas Rao']]],
    ['c-2', 'fm-2', 'u-f1', 'Onion', 'Red', 4, '2026-10-15', '2027-02-10', 40, 'Growing', [['2026-10-15', 'Sowing', 'Crop registered', 'Srinivas Rao'], ['2026-11-20', 'Growing', 'Good stand', 'Srinivas Rao']]],
    ['c-3', 'fm-3', 'u-f2', 'Chilli', 'Teja', 5, '2026-08-30', '2027-01-15', 12, 'Flowering', [['2026-08-30', 'Sowing', 'Crop registered', 'Divya K'], ['2026-11-28', 'Flowering', 'Flowering started', 'Divya K']]],
    ['c-4', 'fm-4', 'u-f3', 'Banana', 'Grand Naine', 8, '2026-03-10', '2026-12-30', 200, 'Harvest Ready', [['2026-03-10', 'Sowing', 'Crop registered', 'Srinivas Rao'], ['2026-12-01', 'Harvest Ready', 'Bunches mature', 'Srinivas Rao']]],
    ['c-5', 'fm-5', 'u-f4', 'Mango', 'Banganapalli', 10, '2020-06-01', '2027-05-01', 60, 'Flowering', [['2026-12-01', 'Flowering', 'Orchard flowering', 'Divya K']]],
  ];
  for (const [i, c] of crops.entries()) {
    const [id, farm, farmer, crop, variety, acres, sow, harvest, qty, status, ups] = c;
    await q('INSERT INTO crops (id, farm_id, farmer_id, crop, variety, area_acres, sowing_date, expected_harvest, expected_qty, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      [id, farm, farmer, crop, variety, acres, sow, harvest, qty, status, ts(i)]);
    for (const u of ups) await q('INSERT INTO crop_updates (crop_id, date, status, note, by_name) VALUES (?,?,?,?,?)', [id, ...u]);
  }

  await q(`INSERT INTO requests (id, farmer_id, crop, qty, warehouse_id, date, note, status) VALUES ('r-1','u-f1','Tomato',40,'w-vzm','2026-12-12','First picking','Pending')`);

  // id, warehouse, farmer, crop, variety, grade, qty (t), rate (INR/kg), paid, date, payMode
  const grns = [
    ['g-1', 'w-vzg', 'u-f2', 'Tomato', 'Hybrid', 'A', 3200, 22, 70400000, '2026-12-01', 'Bank Transfer'],
    ['g-2', 'w-vzg', 'u-f4', 'Tomato', 'Hybrid', 'B', 2300, 20, 30000000, '2026-12-03', 'Bank Transfer'],
    ['g-3', 'w-vzg', 'u-f2', 'Onion', 'Red', 'A', 1800, 18, 32400000, '2026-12-04', 'UPI'],
    ['g-4', 'w-vzg', 'u-f4', 'Banana', 'Grand Naine', 'A', 1200, 14, 16800000, '2026-12-05', 'UPI'],
    ['g-5', 'w-vzm', 'u-f1', 'Tomato', 'Hybrid', 'A', 1500, 21, 31500000, '2026-12-02', 'Bank Transfer'],
    ['g-6', 'w-vzm', 'u-f3', 'Mango', 'Banganapalli', 'A', 800, 35, 10000000, '2026-12-06', 'Cheque'],
    ['g-7', 'w-vzm', 'u-f3', 'Chilli', 'Teja', 'A', 400, 90, 36000000, '2026-12-07', 'Bank Transfer'],
  ];
  for (const [i, g] of grns.entries()) {
    const [id, wh, farmer, crop, variety, grade, qty, rate, paid, date, mode] = g;
    await q('INSERT INTO grns (id, warehouse_id, farmer_id, crop, variety, grade, qty, rate, amount, paid, date, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      [id, wh, farmer, crop, variety, grade, qty, rate, qty * 1000 * rate, paid, date, ts(i)]);
    await q('INSERT INTO grn_payments (grn_id, date, amount, mode, txn) VALUES (?,?,?,?,?)', [id, date, paid, mode, '']);
  }

  const sales = [
    ['s-1', 'w-vzg', 'Reliance Fresh', 'Tomato', 500, 28, 'AP31 TA 4521', '2026-12-08', 'Dispatched', 'Unpaid'],
    ['s-2', 'w-vzm', 'DMart', 'Chilli', 100, 110, 'AP35 BC 7788', '2026-12-09', 'Confirmed', 'Unpaid'],
  ];
  for (const [i, s] of sales.entries()) {
    const [id, wh, company, crop, qty, rate, vehicle, date, status, pay] = s;
    await q('INSERT INTO sales (id, warehouse_id, company, crop, qty, rate, amount, vehicle, date, status, payment_status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      [id, wh, company, crop, qty, rate, qty * 1000 * rate, vehicle, date, status, pay, ts(i)]);
  }
  console.log('Demo data loaded. Logins: 9876500001/farmer123, 9000000011/officer123, 9000000021/manager123, admin@evezon.in/evezon123');
}

(async () => {
  const [{ n }] = await q('SELECT COUNT(*) AS n FROM users');
  if (n > 0 && !FORCE) throw new Error('The database already has users. Re-run with --force to wipe everything first.');
  if (FORCE) await wipe();
  if (ADMIN_ONLY) await seedAdmin(); else await seedDemo();
  await pool.end();
})().catch(async (e) => { console.error('Seed failed:', e.message); await pool.end().catch(() => {}); process.exit(1); });
