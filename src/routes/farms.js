// const router = require('express').Router();
// const { q } = require('../db');
// const { HttpError, wrap, uid, V } = require('../util');
// const A = require('../auth');
// const S = require('../serializers');
// const D = require('../data');
// const { SOILS, IRRIGATION } = require('../constants');

// const parse = (body) => {
//   const v = new V(body);
//   const f = {
//     name: v.text('name', 'Farm name', { required: true, max: 150 }),
//     areaAcres: v.num('areaAcres', 'Area', { required: true, gt: 0, max: 100000 }),
//     village: v.text('village', 'Village', { max: 120 }),
//     soil: v.oneOf('soil', 'Soil type', SOILS),
//     irrigation: v.oneOf('irrigation', 'Irrigation', IRRIGATION),
//     lat: v.text('lat', 'Latitude', { max: 30 }),
//     lng: v.text('lng', 'Longitude', { max: 30 }),
//   };
//   return { v, f };
// };

// router.use(A.authenticate, A.requireRole('farmer', 'officer', 'admin'));

// router.post('/', wrap(async (req, res) => {
//   const { v, f } = parse(req.body);
//   const farmerId = req.user.role === 'farmer' ? req.user.id : v.text('farmerId', 'Farmer', { required: true, max: 40 });
//   v.done();
//   const farmer = await D.farmerById(q, farmerId);
//   if (!farmer) throw new HttpError(400, 'Farmer not found', { farmerId: 'Farmer not found' });
//   if (!D.canAccessFarmer(req.user, farmer)) throw new HttpError(403, 'This farmer is not in your list');
//   const id = uid('fm');
//   await q(
//     'INSERT INTO farms (id, farmer_id, name, area_acres, village, soil, irrigation, lat, lng) VALUES (?,?,?,?,?,?,?,?,?)',
//     [id, farmerId, f.name, f.areaAcres, f.village, f.soil, f.irrigation, f.lat, f.lng]
//   );
//   res.status(201).json(S.farmOut((await q('SELECT * FROM farms WHERE id = ?', [id]))[0]));
// }));

// router.put('/:id', wrap(async (req, res) => {
//   const farm = (await q('SELECT * FROM farms WHERE id = ?', [req.params.id]))[0];
//   if (!farm) throw new HttpError(404, 'Farm not found');
//   if (!D.canAccessFarmer(req.user, await D.farmerById(q, farm.farmer_id))) throw new HttpError(403, 'Not allowed');
//   const { v, f } = parse(req.body);
//   v.done();
//   await q('UPDATE farms SET name=?, area_acres=?, village=?, soil=?, irrigation=?, lat=?, lng=? WHERE id=?',
//     [f.name, f.areaAcres, f.village, f.soil, f.irrigation, f.lat, f.lng, farm.id]);
//   res.json(S.farmOut((await q('SELECT * FROM farms WHERE id = ?', [farm.id]))[0]));
// }));

// module.exports = router;


const router = require('express').Router();
const { q } = require('../db');
const { HttpError, wrap, uid, V } = require('../util');
const A = require('../auth');
const S = require('../serializers');
const D = require('../data');
const M = require('../master');

const parse = async (body) => {
  const [SOILS, IRRIGATION] = await Promise.all([M.values('soil'), M.values('irrigation')]);
  const v = new V(body);
  const f = {
    name: v.text('name', 'Farm name', { required: true, max: 150 }),
    areaAcres: v.num('areaAcres', 'Area', { required: true, gt: 0, max: 100000 }),
    village: v.text('village', 'Village', { max: 120 }),
    soil: v.oneOf('soil', 'Soil type', SOILS),
    irrigation: v.oneOf('irrigation', 'Irrigation', IRRIGATION),
    lat: v.text('lat', 'Latitude', { max: 30 }),
    lng: v.text('lng', 'Longitude', { max: 30 }),
  };
  return { v, f };
};

router.use(A.authenticate, A.requireRole('farmer', 'officer', 'admin'));

router.post('/', wrap(async (req, res) => {
  const { v, f } = await parse(req.body);
  const farmerId = req.user.role === 'farmer' ? req.user.id : v.text('farmerId', 'Farmer', { required: true, max: 40 });
  v.done();
  const farmer = await D.farmerById(q, farmerId);
  if (!farmer) throw new HttpError(400, 'Farmer not found', { farmerId: 'Farmer not found' });
  if (!D.canAccessFarmer(req.user, farmer)) throw new HttpError(403, 'This farmer is not in your list');
  const id = uid('fm');
  await q(
    'INSERT INTO farms (id, farmer_id, name, area_acres, village, soil, irrigation, lat, lng) VALUES (?,?,?,?,?,?,?,?,?)',
    [id, farmerId, f.name, f.areaAcres, f.village, f.soil, f.irrigation, f.lat, f.lng]
  );
  res.status(201).json(S.farmOut((await q('SELECT * FROM farms WHERE id = ?', [id]))[0]));
}));

router.put('/:id', wrap(async (req, res) => {
  const farm = (await q('SELECT * FROM farms WHERE id = ?', [req.params.id]))[0];
  if (!farm) throw new HttpError(404, 'Farm not found');
  if (!D.canAccessFarmer(req.user, await D.farmerById(q, farm.farmer_id))) throw new HttpError(403, 'Not allowed');
  const { v, f } = await parse(req.body);
  v.done();
  await q('UPDATE farms SET name=?, area_acres=?, village=?, soil=?, irrigation=?, lat=?, lng=? WHERE id=?',
    [f.name, f.areaAcres, f.village, f.soil, f.irrigation, f.lat, f.lng, farm.id]);
  res.json(S.farmOut((await q('SELECT * FROM farms WHERE id = ?', [farm.id]))[0]));
}));

module.exports = router;

