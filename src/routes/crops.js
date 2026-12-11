// const router = require('express').Router();
// const { q, tx, cq } = require('../db');
// const { HttpError, wrap, uid, V, today, isValidDate } = require('../util');
// const A = require('../auth');
// const S = require('../serializers');
// const D = require('../data');
// const { CROPS, STAGES } = require('../constants');
// const { removeFile } = require('./media');

// router.use(A.authenticate);

// const parse = (body) => {
//   const v = new V(body);
//   const c = {
//     farmId: v.text('farmId', 'Farm', { required: true, max: 40 }),
//     crop: v.oneOf('crop', 'Crop', CROPS, { required: true }),
//     variety: v.text('variety', 'Variety', { max: 80 }),
//     areaAcres: v.num('areaAcres', 'Area', { required: true, gt: 0, max: 100000 }),
//     sowingDate: v.date('sowingDate', 'Sowing date', { required: true }),
//     expectedHarvest: v.date('expectedHarvest', 'Expected harvest date'),
//     expectedQty: v.num('expectedQty', 'Expected production', { min: 0, max: 1000000 }) || 0,
//   };
//   return { v, c };
// };

// // Loads a farm and checks the caller may work on its farmer's records.
// async function accessibleFarm(user, farmId) {
//   const farm = (await q('SELECT * FROM farms WHERE id = ?', [farmId]))[0];
//   if (!farm) throw new HttpError(400, 'Farm not found', { farmId: 'Farm not found' });
//   if (!D.canAccessFarmer(user, await D.farmerById(q, farm.farmer_id))) throw new HttpError(403, 'Not allowed');
//   return farm;
// }
// async function accessibleCrop(user, cropId) {
//   const crop = (await q('SELECT * FROM crops WHERE id = ?', [cropId]))[0];
//   if (!crop) throw new HttpError(404, 'Crop not found');
//   if (!D.canAccessFarmer(user, await D.farmerById(q, crop.farmer_id))) throw new HttpError(403, 'Not allowed');
//   return crop;
// }
// const loadCrop = async (id) => {
//   const crop = (await q('SELECT * FROM crops WHERE id = ?', [id]))[0];
//   const ups = await q('SELECT * FROM crop_updates WHERE crop_id = ? ORDER BY date, id', [id]);
//   return S.cropOut(crop, ups);
// };

// router.post('/', A.requireRole('farmer', 'officer', 'admin'), wrap(async (req, res) => {
//   const { v, c } = parse(req.body);
//   v.done();
//   const farm = await accessibleFarm(req.user, c.farmId);
//   const id = uid('c');
//   await tx(async (conn) => {
//     const run = (s, p) => cq(conn, s, p);
//     await run(
//       `INSERT INTO crops (id, farm_id, farmer_id, crop, variety, area_acres, sowing_date, expected_harvest, expected_qty, status, registered_by)
//        VALUES (?,?,?,?,?,?,?,?,?, 'Sowing', ?)`,
//       [id, farm.id, farm.farmer_id, c.crop, c.variety, c.areaAcres, c.sowingDate, c.expectedHarvest, c.expectedQty, req.user.id]
//     );
//     await run(`INSERT INTO crop_updates (crop_id, date, status, note, by_name) VALUES (?, ?, 'Sowing', 'Crop registered', ?)`, [id, today(), req.user.name]);
//   });
//   res.status(201).json(await loadCrop(id));
// }));

// router.put('/:id', A.requireRole('farmer', 'officer', 'admin'), wrap(async (req, res) => {
//   const crop = await accessibleCrop(req.user, req.params.id);
//   const { v, c } = parse(req.body);
//   v.done();
//   const farm = await accessibleFarm(req.user, c.farmId);
//   await q(
//     `UPDATE crops SET farm_id=?, farmer_id=?, crop=?, variety=?, area_acres=?, sowing_date=?, expected_harvest=?, expected_qty=? WHERE id=?`,
//     [farm.id, farm.farmer_id, c.crop, c.variety, c.areaAcres, c.sowingDate, c.expectedHarvest, c.expectedQty, crop.id]
//   );
//   res.json(await loadCrop(crop.id));
// }));

// // POST /api/crops/:id/updates  { status, note, expectedQty } - field officer logs a stage change
// router.post('/:id/updates', A.requireRole('officer', 'admin'), wrap(async (req, res) => {
//   const crop = await accessibleCrop(req.user, req.params.id);
//   const v = new V(req.body);
//   const status = v.oneOf('status', 'Stage', STAGES, { required: true });
//   const note = v.text('note', 'Notes', { max: 2000 });
//   const expectedQty = v.num('expectedQty', 'Expected production', { min: 0, max: 1000000 });
//   const date = isValidDate(String((req.body || {}).date || '')) ? req.body.date : today();
//   v.done();
//   await tx(async (conn) => {
//     const run = (s, p) => cq(conn, s, p);
//     await run('INSERT INTO crop_updates (crop_id, date, status, note, by_name) VALUES (?,?,?,?,?)', [crop.id, date, status, note || '', req.user.name]);
//     await run('UPDATE crops SET status = ?, expected_qty = ? WHERE id = ?', [status, expectedQty === null ? crop.expected_qty : expectedQty, crop.id]);
//   });
//   res.json(await loadCrop(crop.id));
// }));

// router.delete('/:id', A.requireRole('farmer', 'officer', 'admin'), wrap(async (req, res) => {
//   const crop = await accessibleCrop(req.user, req.params.id);
//   const files = await q(`SELECT file FROM media WHERE owner_type = 'crop' AND owner_id = ?`, [crop.id]);
//   await q('DELETE FROM crops WHERE id = ?', [crop.id]);
//   await q(`DELETE FROM media WHERE owner_type = 'crop' AND owner_id = ?`, [crop.id]);
//   files.forEach((f) => removeFile(f.file));
//   res.json({ ok: true });
// }));

// module.exports = router;


const router = require('express').Router();
const { q, tx, cq } = require('../db');
const { HttpError, wrap, uid, V, today, isValidDate } = require('../util');
const A = require('../auth');
const S = require('../serializers');
const D = require('../data');
const { STAGES } = require('../constants');
const M = require('../master');
const { removeFile } = require('./media');

router.use(A.authenticate);

const parse = async (body) => {
  const CROPS = await M.values('crop');
  const v = new V(body);
  const c = {
    farmId: v.text('farmId', 'Farm', { required: true, max: 40 }),
    crop: v.oneOf('crop', 'Crop', CROPS, { required: true }),
    variety: v.text('variety', 'Variety', { max: 80 }),
    areaAcres: v.num('areaAcres', 'Area', { required: true, gt: 0, max: 100000 }),
    sowingDate: v.date('sowingDate', 'Sowing date', { required: true }),
    expectedHarvest: v.date('expectedHarvest', 'Expected harvest date'),
    expectedQty: v.num('expectedQty', 'Expected production', { min: 0, max: 1000000 }) || 0,
  };
  return { v, c };
};

// Loads a farm and checks the caller may work on its farmer's records.
async function accessibleFarm(user, farmId) {
  const farm = (await q('SELECT * FROM farms WHERE id = ?', [farmId]))[0];
  if (!farm) throw new HttpError(400, 'Farm not found', { farmId: 'Farm not found' });
  if (!D.canAccessFarmer(user, await D.farmerById(q, farm.farmer_id))) throw new HttpError(403, 'Not allowed');
  return farm;
}
async function accessibleCrop(user, cropId) {
  const crop = (await q('SELECT * FROM crops WHERE id = ?', [cropId]))[0];
  if (!crop) throw new HttpError(404, 'Crop not found');
  if (!D.canAccessFarmer(user, await D.farmerById(q, crop.farmer_id))) throw new HttpError(403, 'Not allowed');
  return crop;
}
const loadCrop = async (id) => {
  const crop = (await q('SELECT * FROM crops WHERE id = ?', [id]))[0];
  const ups = await q('SELECT * FROM crop_updates WHERE crop_id = ? ORDER BY date, id', [id]);
  return S.cropOut(crop, ups);
};

router.post('/', A.requireRole('farmer', 'officer', 'admin'), wrap(async (req, res) => {
  const { v, c } = await parse(req.body);
  v.done();
  const farm = await accessibleFarm(req.user, c.farmId);
  const id = uid('c');
  await tx(async (conn) => {
    const run = (s, p) => cq(conn, s, p);
    await run(
      `INSERT INTO crops (id, farm_id, farmer_id, crop, variety, area_acres, sowing_date, expected_harvest, expected_qty, status, registered_by)
       VALUES (?,?,?,?,?,?,?,?,?, 'Sowing', ?)`,
      [id, farm.id, farm.farmer_id, c.crop, c.variety, c.areaAcres, c.sowingDate, c.expectedHarvest, c.expectedQty, req.user.id]
    );
    await run(`INSERT INTO crop_updates (crop_id, date, status, note, by_name) VALUES (?, ?, 'Sowing', 'Crop registered', ?)`, [id, today(), req.user.name]);
  });
  res.status(201).json(await loadCrop(id));
}));

router.put('/:id', A.requireRole('farmer', 'officer', 'admin'), wrap(async (req, res) => {
  const crop = await accessibleCrop(req.user, req.params.id);
  const { v, c } = await parse(req.body);
  v.done();
  const farm = await accessibleFarm(req.user, c.farmId);
  await q(
    `UPDATE crops SET farm_id=?, farmer_id=?, crop=?, variety=?, area_acres=?, sowing_date=?, expected_harvest=?, expected_qty=? WHERE id=?`,
    [farm.id, farm.farmer_id, c.crop, c.variety, c.areaAcres, c.sowingDate, c.expectedHarvest, c.expectedQty, crop.id]
  );
  res.json(await loadCrop(crop.id));
}));

// POST /api/crops/:id/updates  { status, note, expectedQty } - field officer logs a stage change
router.post('/:id/updates', A.requireRole('officer', 'admin'), wrap(async (req, res) => {
  const crop = await accessibleCrop(req.user, req.params.id);
  const v = new V(req.body);
  const status = v.oneOf('status', 'Stage', STAGES, { required: true });
  const note = v.text('note', 'Notes', { max: 2000 });
  const expectedQty = v.num('expectedQty', 'Expected production', { min: 0, max: 1000000 });
  const date = isValidDate(String((req.body || {}).date || '')) ? req.body.date : today();
  v.done();
  await tx(async (conn) => {
    const run = (s, p) => cq(conn, s, p);
    await run('INSERT INTO crop_updates (crop_id, date, status, note, by_name) VALUES (?,?,?,?,?)', [crop.id, date, status, note || '', req.user.name]);
    await run('UPDATE crops SET status = ?, expected_qty = ? WHERE id = ?', [status, expectedQty === null ? crop.expected_qty : expectedQty, crop.id]);
  });
  res.json(await loadCrop(crop.id));
}));

router.delete('/:id', A.requireRole('farmer', 'officer', 'admin'), wrap(async (req, res) => {
  const crop = await accessibleCrop(req.user, req.params.id);
  const files = await q(`SELECT file FROM media WHERE owner_type = 'crop' AND owner_id = ?`, [crop.id]);
  await q('DELETE FROM crops WHERE id = ?', [crop.id]);
  await q(`DELETE FROM media WHERE owner_type = 'crop' AND owner_id = ?`, [crop.id]);
  files.forEach((f) => removeFile(f.file));
  res.json({ ok: true });
}));

module.exports = router;

