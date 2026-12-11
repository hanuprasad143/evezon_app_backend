// DB rows (snake_case) -> the camelCase shapes the mobile app already uses.
const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
const iso = (s) => (s ? new Date(String(s).replace(' ', 'T') + (String(s).endsWith('Z') ? '' : 'Z')).toISOString() : undefined);
const n = (v) => (v === null || v === undefined ? v : Number(v));

// opts.aadhaar: include the Aadhaar number. Password hash is NEVER sent.
const userOut = (r, { aadhaar = true } = {}) => compact({
  id: r.id, role: r.role, name: r.name, email: r.email, phone: r.phone,
  village: r.village, district: r.district, state: r.state, address: r.address,
  aadhaar: aadhaar ? r.aadhaar : undefined,
  bankName: r.bank_name, accountNo: r.account_no, ifsc: r.ifsc,
  officerId: r.officer_id, warehouseId: r.warehouse_id, enrolledBy: r.enrolled_by,
  createdAt: iso(r.created_at),
});

// What a farmer may see of a warehouse manager (to call them).
const userBrief = (r) => compact({ id: r.id, role: r.role, name: r.name, phone: r.phone, district: r.district, warehouseId: r.warehouse_id });

const warehouseOut = (r) => compact({
  id: r.id, name: r.name, district: r.district, state: r.state, capacity: n(r.capacity),
  address: r.address, managerId: r.manager_id, createdAt: iso(r.created_at),
});

const farmOut = (r) => compact({
  id: r.id, farmerId: r.farmer_id, name: r.name, areaAcres: n(r.area_acres), village: r.village,
  soil: r.soil, irrigation: r.irrigation, lat: r.lat, lng: r.lng, createdAt: iso(r.created_at),
});

const cropOut = (r, updates = []) => compact({
  id: r.id, farmId: r.farm_id, farmerId: r.farmer_id, crop: r.crop, variety: r.variety,
  areaAcres: n(r.area_acres), sowingDate: r.sowing_date, expectedHarvest: r.expected_harvest,
  expectedQty: n(r.expected_qty), status: r.status, registeredBy: r.registered_by,
  createdAt: iso(r.created_at),
  updates: updates.map((u) => ({ date: u.date, status: u.status, note: u.note || '', by: u.by_name || '' })),
});

const grnOut = (r, payments = []) => compact({
  id: r.id, warehouseId: r.warehouse_id, farmerId: r.farmer_id, crop: r.crop, variety: r.variety,
  grade: r.grade, qty: n(r.qty), rate: n(r.rate), amount: n(r.amount), paid: n(r.paid),
  date: r.date, receivedBy: r.received_by, requestId: r.request_id, createdAt: iso(r.created_at),
  payments: payments.map((p) => ({ date: p.date, amount: n(p.amount), mode: p.mode, txn: p.txn || '' })),
});

const saleOut = (r) => compact({
  id: r.id, warehouseId: r.warehouse_id, company: r.company, crop: r.crop, qty: n(r.qty), rate: n(r.rate),
  amount: n(r.amount), vehicle: r.vehicle, date: r.date, status: r.status, paymentStatus: r.payment_status,
  createdAt: iso(r.created_at),
});

const requestOut = (r) => compact({
  id: r.id, farmerId: r.farmer_id, crop: r.crop, qty: n(r.qty), warehouseId: r.warehouse_id,
  date: r.date, note: r.note, status: r.status, createdAt: iso(r.created_at),
});

const mediaOut = (r) => compact({
  id: r.id, ownerType: r.owner_type, ownerId: r.owner_id, farmerId: r.farmer_id, purpose: r.purpose,
  kind: r.kind, mime: r.mime, size: n(r.size_bytes), stage: r.stage, caption: r.caption,
  by: r.by_name, uploadedBy: r.uploaded_by, createdAt: iso(r.created_at),
});

module.exports = { mediaOut, userOut, userBrief, warehouseOut, farmOut, cropOut, grnOut, saleOut, requestOut };
