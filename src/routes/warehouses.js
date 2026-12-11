const router = require('express').Router();
const { q } = require('../db');
const { HttpError, wrap, uid, V } = require('../util');
const A = require('../auth');
const S = require('../serializers');
const D = require('../data');

router.use(A.authenticate, A.requireRole('admin'));

const parse = (body) => {
  const v = new V(body);
  const w = {
    name: v.text('name', 'Warehouse name', { required: true, max: 150 }),
    district: v.text('district', 'District', { required: true, max: 100 }),
    state: v.text('state', 'State', { max: 60 }),
    capacity: v.num('capacity', 'Capacity', { required: true, gt: 0, max: 100000000 }),
    address: v.text('address', 'Address', { max: 255 }),
  };
  v.done();
  return w;
};

router.post('/', wrap(async (req, res) => {
  const w = parse(req.body);
  const id = uid('w');
  await q('INSERT INTO warehouses (id, name, district, state, capacity, address) VALUES (?,?,?,?,?,?)', [id, w.name, w.district, w.state, w.capacity, w.address]);
  res.status(201).json(S.warehouseOut(await D.warehouseById(q, id)));
}));

router.put('/:id', wrap(async (req, res) => {
  if (!(await D.warehouseById(q, req.params.id))) throw new HttpError(404, 'Warehouse not found');
  const w = parse(req.body);
  await q('UPDATE warehouses SET name=?, district=?, state=?, capacity=?, address=? WHERE id=?', [w.name, w.district, w.state, w.capacity, w.address, req.params.id]);
  res.json(S.warehouseOut(await D.warehouseById(q, req.params.id)));
}));

module.exports = router;
