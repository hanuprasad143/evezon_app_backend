// // Shared data access: permissions, stock maths and the per-role "sync" snapshot.
// const { q } = require('./db');
// const S = require('./serializers');
// const { round } = require('./util');

// const WH_SQL = `SELECT w.*, (SELECT u.id FROM users u WHERE u.role = 'manager' AND u.warehouse_id = w.id ORDER BY u.created_at, u.id LIMIT 1) AS manager_id FROM warehouses w`;

// const warehouseById = async (run, id) => (await run(`${WH_SQL} WHERE w.id = ?`, [id]))[0];
// const farmerById = async (run, id) => (await run(`SELECT * FROM users WHERE id = ? AND role = 'farmer'`, [id]))[0];

// // Can this staff member / farmer act on this farmer's records?
// const canAccessFarmer = (user, farmer) => {
//   if (!farmer || farmer.role !== 'farmer') return false;
//   if (user.role === 'admin') return true;
//   if (user.role === 'farmer') return farmer.id === user.id;
//   if (user.role === 'officer') {
//     return farmer.officer_id === user.id || (!farmer.officer_id && !!user.district && farmer.district === user.district);
//   }
//   return false;
// };

// // Tonnes in stock = received (GRNs) - sold (non-cancelled sales). Returns { [warehouseId]: { [crop]: tonnes } }.
// async function stockMap(run, onlyWarehouseId) {
//   const p = onlyWarehouseId ? [onlyWarehouseId] : [];
//   const rec = await run(`SELECT warehouse_id, crop, SUM(qty) AS qty FROM grns ${onlyWarehouseId ? 'WHERE warehouse_id = ?' : ''} GROUP BY warehouse_id, crop`, p);
//   const sold = await run(`SELECT warehouse_id, crop, SUM(qty) AS qty FROM sales WHERE status <> 'Cancelled' ${onlyWarehouseId ? 'AND warehouse_id = ?' : ''} GROUP BY warehouse_id, crop`, p);
//   const m = {};
//   const add = (r, sign) => {
//     m[r.warehouse_id] = m[r.warehouse_id] || {};
//     m[r.warehouse_id][r.crop] = (m[r.warehouse_id][r.crop] || 0) + sign * Number(r.qty);
//   };
//   rec.forEach((r) => add(r, 1));
//   sold.forEach((r) => add(r, -1));
//   Object.keys(m).forEach((w) => {
//     Object.keys(m[w]).forEach((c) => {
//       m[w][c] = round(m[w][c], 3);
//       if (m[w][c] <= 0) delete m[w][c];
//     });
//   });
//   return m;
// }
// const stockQty = async (run, warehouseId, crop) => ((await stockMap(run, warehouseId))[warehouseId] || {})[crop] || 0;

// const byNewest = 'ORDER BY created_at DESC, id';
// const byDateNewest = 'ORDER BY date DESC, created_at DESC, id';

// async function loadFarmers(user) {
//   if (user.role === 'admin' || user.role === 'manager') return q(`SELECT * FROM users WHERE role = 'farmer' ${byNewest}`);
//   if (user.role === 'officer') {
//     return q(`SELECT * FROM users WHERE role = 'farmer' AND (officer_id = ? OR (officer_id IS NULL AND district = ?)) ${byNewest}`, [user.id, user.district || '']);
//   }
//   return [user]; // farmer: only themselves
// }

// // Everything this user is allowed to see, in the same shape the app's old local `db` had.
// async function buildDb(user) {
//   const role = user.role;
//   const farmers = await loadFarmers(user);
//   const farmerIds = farmers.map((f) => f.id);
//   const inIds = (sql, ids, order = '') => (ids.length ? q(`${sql} IN (?) ${order}`, [ids]) : Promise.resolve([]));

//   // ---- users
//   let userRows;
//   if (role === 'admin') userRows = await q(`SELECT * FROM users ${byNewest}`);
//   else if (role === 'farmer') userRows = [user, ...(await q(`SELECT * FROM users WHERE role = 'manager' ${byNewest}`))];
//   else userRows = [user, ...farmers.filter((f) => f.id !== user.id)];
//   const users = userRows.map((r) => {
//     if (r.id === user.id || role === 'admin' || role === 'officer') return S.userOut(r);
//     if (role === 'manager') return S.userOut(r, { aadhaar: false });
//     return S.userBrief(r); // farmer looking at managers
//   });

//   // ---- farms / crops
//   const farmRows = role === 'admin' ? await q(`SELECT * FROM farms ${byNewest}`)
//     : role === 'manager' ? [] : await inIds('SELECT * FROM farms WHERE farmer_id', farmerIds, byNewest);
//   const cropRows = role === 'admin' ? await q(`SELECT * FROM crops ${byNewest}`)
//     : role === 'manager' ? [] : await inIds('SELECT * FROM crops WHERE farmer_id', farmerIds, byNewest);
//   const updRows = await inIds('SELECT * FROM crop_updates WHERE crop_id', cropRows.map((c) => c.id), 'ORDER BY date, id');
//   const updBy = {};
//   updRows.forEach((u) => (updBy[u.crop_id] = updBy[u.crop_id] || []).push(u));

//   // ---- grns (+payments)
//   let grnRows;
//   if (role === 'admin') grnRows = await q(`SELECT * FROM grns ${byDateNewest}`);
//   else if (role === 'manager') grnRows = await q(`SELECT * FROM grns WHERE warehouse_id = ? ${byDateNewest}`, [user.warehouse_id || '']);
//   else grnRows = await inIds('SELECT * FROM grns WHERE farmer_id', farmerIds, byDateNewest);
//   const payRows = await inIds('SELECT * FROM grn_payments WHERE grn_id', grnRows.map((g) => g.id), 'ORDER BY date, id');
//   const payBy = {};
//   payRows.forEach((p) => (payBy[p.grn_id] = payBy[p.grn_id] || []).push(p));

//   // ---- sales / requests
//   let saleRows = [];
//   if (role === 'admin') saleRows = await q(`SELECT * FROM sales ${byDateNewest}`);
//   else if (role === 'manager') saleRows = await q(`SELECT * FROM sales WHERE warehouse_id = ? ${byDateNewest}`, [user.warehouse_id || '']);

//   let reqRows = [];
//   if (role === 'admin') reqRows = await q(`SELECT * FROM requests ${byDateNewest}`);
//   else if (role === 'manager') reqRows = await q(`SELECT * FROM requests WHERE warehouse_id = ? ${byDateNewest}`, [user.warehouse_id || '']);
//   else if (role === 'farmer') reqRows = await q(`SELECT * FROM requests WHERE farmer_id = ? ${byDateNewest}`, [user.id]);

//   // ---- photos & videos (metadata only; the files are fetched one by one from /api/media/:id/file)
//   let mediaRows;
//   if (role === 'admin') mediaRows = await q(`SELECT * FROM media ${byNewest}`);
//   else if (role === 'manager') mediaRows = await q(`SELECT * FROM media WHERE owner_type = 'user' AND purpose = 'profile' ${byNewest}`);
//   else {
//     const ids = [...new Set([...farmerIds, user.id])];
//     mediaRows = await q(`SELECT * FROM media WHERE farmer_id IN (?) OR (owner_type = 'user' AND owner_id = ?) ${byNewest}`, [ids, user.id]);
//   }

//   const warehouses = (await q(`${WH_SQL} ORDER BY w.created_at, w.name`)).map(S.warehouseOut);
//   const stock = await stockMap(q);

//   return {
//     users,
//     warehouses,
//     farms: farmRows.map(S.farmOut),
//     crops: cropRows.map((c) => S.cropOut(c, updBy[c.id] || [])),
//     grns: grnRows.map((g) => S.grnOut(g, payBy[g.id] || [])),
//     sales: saleRows.map(S.saleOut),
//     requests: reqRows.map(S.requestOut),
//     stock,
//     media: mediaRows.map(S.mediaOut),
//   };
// }

// module.exports = { WH_SQL, warehouseById, farmerById, canAccessFarmer, stockMap, stockQty, buildDb };

// Shared data access: permissions, stock maths and the per-role "sync" snapshot.
const { q } = require('./db');
const S = require('./serializers');
const { round } = require('./util');
const M = require('./master');

const WH_SQL = `SELECT w.*, (SELECT u.id FROM users u WHERE u.role = 'manager' AND u.warehouse_id = w.id ORDER BY u.created_at, u.id LIMIT 1) AS manager_id FROM warehouses w`;

const warehouseById = async (run, id) => (await run(`${WH_SQL} WHERE w.id = ?`, [id]))[0];
const farmerById = async (run, id) => (await run(`SELECT * FROM users WHERE id = ? AND role = 'farmer'`, [id]))[0];

// Can this staff member / farmer act on this farmer's records?
const canAccessFarmer = (user, farmer) => {
  if (!farmer || farmer.role !== 'farmer') return false;
  if (user.role === 'admin') return true;
  if (user.role === 'farmer') return farmer.id === user.id;
  if (user.role === 'officer') {
    return farmer.officer_id === user.id || (!farmer.officer_id && !!user.district && farmer.district === user.district);
  }
  return false;
};

// Tonnes in stock = received (GRNs) - sold (non-cancelled sales). Returns { [warehouseId]: { [crop]: tonnes } }.
async function stockMap(run, onlyWarehouseId) {
  const p = onlyWarehouseId ? [onlyWarehouseId] : [];
  const rec = await run(`SELECT warehouse_id, crop, SUM(qty) AS qty FROM grns ${onlyWarehouseId ? 'WHERE warehouse_id = ?' : ''} GROUP BY warehouse_id, crop`, p);
  const sold = await run(`SELECT warehouse_id, crop, SUM(qty) AS qty FROM sales WHERE status <> 'Cancelled' ${onlyWarehouseId ? 'AND warehouse_id = ?' : ''} GROUP BY warehouse_id, crop`, p);
  const m = {};
  const add = (r, sign) => {
    m[r.warehouse_id] = m[r.warehouse_id] || {};
    m[r.warehouse_id][r.crop] = (m[r.warehouse_id][r.crop] || 0) + sign * Number(r.qty);
  };
  rec.forEach((r) => add(r, 1));
  sold.forEach((r) => add(r, -1));
  Object.keys(m).forEach((w) => {
    Object.keys(m[w]).forEach((c) => {
      m[w][c] = round(m[w][c], 3);
      if (m[w][c] <= 0) delete m[w][c];
    });
  });
  return m;
}
const stockQty = async (run, warehouseId, crop) => ((await stockMap(run, warehouseId))[warehouseId] || {})[crop] || 0;

const byNewest = 'ORDER BY created_at DESC, id';
const byDateNewest = 'ORDER BY date DESC, created_at DESC, id';

async function loadFarmers(user) {
  if (user.role === 'admin' || user.role === 'manager') return q(`SELECT * FROM users WHERE role = 'farmer' ${byNewest}`);
  if (user.role === 'officer') {
    return q(`SELECT * FROM users WHERE role = 'farmer' AND (officer_id = ? OR (officer_id IS NULL AND district = ?)) ${byNewest}`, [user.id, user.district || '']);
  }
  return [user]; // farmer: only themselves
}

// Everything this user is allowed to see, in the same shape the app's old local `db` had.
async function buildDb(user) {
  const role = user.role;
  const farmers = await loadFarmers(user);
  const farmerIds = farmers.map((f) => f.id);
  const inIds = (sql, ids, order = '') => (ids.length ? q(`${sql} IN (?) ${order}`, [ids]) : Promise.resolve([]));

  // ---- users
  let userRows;
  if (role === 'admin') userRows = await q(`SELECT * FROM users ${byNewest}`);
  else if (role === 'farmer') userRows = [user, ...(await q(`SELECT * FROM users WHERE role = 'manager' ${byNewest}`))];
  else userRows = [user, ...farmers.filter((f) => f.id !== user.id)];
  const users = userRows.map((r) => {
    if (r.id === user.id || role === 'admin' || role === 'officer') return S.userOut(r);
    if (role === 'manager') return S.userOut(r, { aadhaar: false });
    return S.userBrief(r); // farmer looking at managers
  });

  // ---- farms / crops
  const farmRows = role === 'admin' ? await q(`SELECT * FROM farms ${byNewest}`)
    : role === 'manager' ? [] : await inIds('SELECT * FROM farms WHERE farmer_id', farmerIds, byNewest);
  const cropRows = role === 'admin' ? await q(`SELECT * FROM crops ${byNewest}`)
    : role === 'manager' ? [] : await inIds('SELECT * FROM crops WHERE farmer_id', farmerIds, byNewest);
  const updRows = await inIds('SELECT * FROM crop_updates WHERE crop_id', cropRows.map((c) => c.id), 'ORDER BY date, id');
  const updBy = {};
  updRows.forEach((u) => (updBy[u.crop_id] = updBy[u.crop_id] || []).push(u));

  // ---- grns (+payments)
  let grnRows;
  if (role === 'admin') grnRows = await q(`SELECT * FROM grns ${byDateNewest}`);
  else if (role === 'manager') grnRows = await q(`SELECT * FROM grns WHERE warehouse_id = ? ${byDateNewest}`, [user.warehouse_id || '']);
  else grnRows = await inIds('SELECT * FROM grns WHERE farmer_id', farmerIds, byDateNewest);
  const payRows = await inIds('SELECT * FROM grn_payments WHERE grn_id', grnRows.map((g) => g.id), 'ORDER BY date, id');
  const payBy = {};
  payRows.forEach((p) => (payBy[p.grn_id] = payBy[p.grn_id] || []).push(p));

  // ---- sales / requests
  let saleRows = [];
  if (role === 'admin') saleRows = await q(`SELECT * FROM sales ${byDateNewest}`);
  else if (role === 'manager') saleRows = await q(`SELECT * FROM sales WHERE warehouse_id = ? ${byDateNewest}`, [user.warehouse_id || '']);

  let reqRows = [];
  if (role === 'admin') reqRows = await q(`SELECT * FROM requests ${byDateNewest}`);
  else if (role === 'manager') reqRows = await q(`SELECT * FROM requests WHERE warehouse_id = ? ${byDateNewest}`, [user.warehouse_id || '']);
  else if (role === 'farmer') reqRows = await q(`SELECT * FROM requests WHERE farmer_id = ? ${byDateNewest}`, [user.id]);

  // ---- photos & videos (metadata only; the files are fetched one by one from /api/media/:id/file)
  let mediaRows;
  if (role === 'admin') mediaRows = await q(`SELECT * FROM media ${byNewest}`);
  else if (role === 'manager') mediaRows = await q(`SELECT * FROM media WHERE owner_type = 'user' AND purpose = 'profile' ${byNewest}`);
  else {
    const ids = [...new Set([...farmerIds, user.id])];
    mediaRows = await q(`SELECT * FROM media WHERE farmer_id IN (?) OR (owner_type = 'user' AND owner_id = ?) ${byNewest}`, [ids, user.id]);
  }

  const warehouses = (await q(`${WH_SQL} ORDER BY w.created_at, w.name`)).map(S.warehouseOut);
  const stock = await stockMap(q);

  return {
    users,
    warehouses,
    farms: farmRows.map(S.farmOut),
    crops: cropRows.map((c) => S.cropOut(c, updBy[c.id] || [])),
    grns: grnRows.map((g) => S.grnOut(g, payBy[g.id] || [])),
    sales: saleRows.map(S.saleOut),
    requests: reqRows.map(S.requestOut),
    stock,
    media: mediaRows.map(S.mediaOut),
    master: await M.grouped({ includeInactive: role === 'admin' }),
  };
}

module.exports = { WH_SQL, warehouseById, farmerById, canAccessFarmer, stockMap, stockQty, buildDb };

