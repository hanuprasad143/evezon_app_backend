// Photos and videos: upload, view (with Range support so videos can seek) and delete.
//
//   POST   /api/media            multipart/form-data: file + ownerType (user|farm|crop) + ownerId
//                                + purpose (profile|cover|gallery) [+ stage, caption]
//   GET    /api/media/:id/file   the file itself (needs the Bearer token, like every other call)
//   DELETE /api/media/:id
//
// Who may do what follows the rest of the API: farmers work on their own records, officers on their
// farmers', admins on everything. Managers can only set their own profile photo.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const router = require('express').Router();
const multer = require('multer');
const config = require('../config');
const { q, tx, cq } = require('../db');
const { HttpError, wrap, uid, V } = require('../util');
const A = require('../auth');
const S = require('../serializers');
const D = require('../data');
const { STAGES } = require('../constants');

fs.mkdirSync(config.uploadDir, { recursive: true });

const MB = 1024 * 1024;
const MAX_PER_OWNER = 120; // photos + videos per crop / farm - stops runaway uploads

// mime type -> [kind, file extension]
const TYPES = {
  'image/jpeg': ['image', '.jpg'], 'image/jpg': ['image', '.jpg'], 'image/pjpeg': ['image', '.jpg'],
  'image/png': ['image', '.png'], 'image/x-png': ['image', '.png'],
  'image/webp': ['image', '.webp'],
  'image/heic': ['image', '.heic'], 'image/heif': ['image', '.heic'],
  'image/heic-sequence': ['image', '.heic'], 'image/heif-sequence': ['image', '.heic'],
  'video/mp4': ['video', '.mp4'], 'video/quicktime': ['video', '.mov'], 'video/3gpp': ['video', '.3gp'],
  'video/webm': ['video', '.webm'], 'video/x-m4v': ['video', '.mp4'],
};

const normMime = (m) => {
  const clean = String(m || '').toLowerCase().split(';')[0].trim();
  if (clean === 'image/jpg' || clean === 'image/pjpeg') return 'image/jpeg';
  if (clean === 'image/x-png') return 'image/png';
  return clean;
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.uploadDir),
  // the name on disk is random and its extension comes from the checked mime type - never from the client's file name
  filename: (req, file, cb) => cb(null, `${crypto.randomBytes(16).toString('hex')}${(TYPES[normMime(file.mimetype)] || [])[1] || '.bin'}`),
});
const upload = multer({
  storage,
  limits: { fileSize: config.maxVideoMb * MB, files: 1, fields: 10, fieldSize: 2000 },
  fileFilter: (req, file, cb) => {
    file.mimetype = normMime(file.mimetype);
    if (TYPES[file.mimetype]) return cb(null, true);
    return cb(new HttpError(400, 'Only photos (JPG, PNG, WebP) and videos (MP4, MOV) can be uploaded'));
  },
});

// Checks the first bytes of the file really are a photo/video container, so a renamed script or page is refused.
async function looksValid(file, mime) {
  const fd = await fs.promises.open(file, 'r');
  try {
    const b = Buffer.alloc(16);
    const { bytesRead } = await fd.read(b, 0, 16, 0);
    if (bytesRead < 12) return false;
    const ascii = (a, z) => b.toString('latin1', a, z);
    if (mime === 'image/jpeg' || mime === 'image/jpg') return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    if (mime === 'image/png') return b[0] === 0x89 && ascii(1, 4) === 'PNG';
    if (mime === 'image/webp') return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
    if (mime === 'video/webm') return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
    // heic / mp4 / mov / 3gp are all ISO-BMFF files: a box type at bytes 4-8
    return ['ftyp', 'moov', 'mdat', 'free', 'wide', 'skip'].includes(ascii(4, 8));
  } finally {
    await fd.close();
  }
}

const remove = (file) => fs.promises.unlink(path.join(config.uploadDir, path.basename(file))).catch(() => {});

// Can this user view the file? Same scoping as the /sync snapshot.
async function canView(user, m) {
  if (user.role === 'admin') return true;
  if (m.owner_type === 'user' && m.owner_id === user.id) return true;
  if (user.role === 'manager') return m.owner_type === 'user' && m.purpose === 'profile'; // farmer faces on receipts
  if (!m.farmer_id) return false;
  return D.canAccessFarmer(user, await D.farmerById(q, m.farmer_id));
}
// Can this user delete it?
async function canManage(user, m) {
  if (user.role === 'admin' || m.uploaded_by === user.id) return true;
  if (m.owner_type === 'user' && m.owner_id === user.id) return true;
  if (!m.farmer_id || user.role === 'manager') return false;
  return D.canAccessFarmer(user, await D.farmerById(q, m.farmer_id));
}

// Works out who the file belongs to, and checks the caller may add to it.
async function resolveOwner(user, ownerType, ownerId) {
  if (ownerType === 'user') {
    const t = (await q('SELECT * FROM users WHERE id = ?', [ownerId]))[0];
    if (!t) throw new HttpError(404, 'Person not found');
    const ok = user.id === t.id || user.role === 'admin' || (t.role === 'farmer' && D.canAccessFarmer(user, t));
    if (!ok) throw new HttpError(403, 'Not allowed');
    return { farmerId: t.role === 'farmer' ? t.id : null };
  }
  if (user.role === 'manager') throw new HttpError(403, 'Not allowed');
  const table = ownerType === 'farm' ? 'farms' : 'crops';
  const row = (await q(`SELECT * FROM ${table} WHERE id = ?`, [ownerId]))[0];
  if (!row) throw new HttpError(404, ownerType === 'farm' ? 'Farm not found' : 'Crop not found');
  if (!D.canAccessFarmer(user, await D.farmerById(q, row.farmer_id))) throw new HttpError(403, 'Not allowed');
  return { farmerId: row.farmer_id, row };
}

router.post('/', A.authenticate, upload.single('file'), wrap(async (req, res) => {
  const file = req.file;
  if (!file) throw new HttpError(400, 'No file received. Choose a photo or video and try again.');
  let replaced = [];
  try {
    const [kind] = TYPES[file.mimetype];
    if (!(await looksValid(file.path, file.mimetype))) throw new HttpError(400, 'This file is not a valid photo or video');
    if (kind === 'image' && file.size > config.maxImageMb * MB) throw new HttpError(413, `Photos can be up to ${config.maxImageMb} MB`);

    const v = new V(req.body);
    const ownerType = v.oneOf('ownerType', 'Owner', ['user', 'farm', 'crop'], { required: true });
    const ownerId = v.text('ownerId', 'Owner', { required: true, max: 40 });
    let purpose = v.oneOf('purpose', 'Purpose', ['profile', 'cover', 'gallery']) || 'gallery';
    let stage = v.oneOf('stage', 'Stage', STAGES);
    const caption = v.text('caption', 'Caption', { max: 255 });
    v.done();

    if (ownerType === 'user') purpose = 'profile';
    else if (purpose === 'profile') purpose = 'cover';
    if (purpose !== 'gallery' && kind !== 'image') throw new HttpError(400, 'Profile and cover pictures must be photos');
    if (ownerType === 'farm') stage = null;

    const { farmerId, row } = await resolveOwner(req.user, ownerType, ownerId);
    if (ownerType === 'crop' && !stage) stage = row.status;

    const id = uid('md');
    await tx(async (conn) => {
      const run = (s, p) => cq(conn, s, p);
      if (purpose !== 'gallery') {
        // one profile / cover picture per owner: the new one replaces the old
        replaced = await run(`SELECT id, file FROM media WHERE owner_type = ? AND owner_id = ? AND purpose = ? FOR UPDATE`, [ownerType, ownerId, purpose]);
        if (replaced.length) await run('DELETE FROM media WHERE id IN (?)', [replaced.map((r) => r.id)]);
      } else {
        const n = (await run('SELECT COUNT(*) AS n FROM media WHERE owner_type = ? AND owner_id = ?', [ownerType, ownerId]))[0].n;
        if (n >= MAX_PER_OWNER) throw new HttpError(409, `You can keep up to ${MAX_PER_OWNER} photos and videos here. Delete some first.`);
      }
      await run(
        `INSERT INTO media (id, owner_type, owner_id, farmer_id, purpose, kind, mime, file, size_bytes, stage, caption, uploaded_by, by_name)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [id, ownerType, ownerId, farmerId, purpose, kind, file.mimetype, file.filename, file.size, stage, caption, req.user.id, req.user.name]
      );
    });
    replaced.forEach((r) => remove(r.file));
    res.status(201).json(S.mediaOut((await q('SELECT * FROM media WHERE id = ?', [id]))[0]));
  } catch (e) {
    remove(file.filename); // never keep a file that was rejected
    throw e;
  }
}));

// The file. sendFile answers HTTP Range requests, which video players need to start playing and to seek.
router.get('/:id/file', A.authenticateMedia, wrap(async (req, res) => {
  const m = (await q('SELECT * FROM media WHERE id = ?', [req.params.id]))[0];
  if (!m || !(await canView(req.user, m))) throw new HttpError(404, 'File not found');
  res.sendFile(path.basename(m.file), {
    root: config.uploadDir,
    dotfiles: 'deny',
    headers: {
      'Content-Type': m.mime,
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'private, max-age=31536000, immutable',
    },
  }, (err) => {
    if (err && !res.headersSent) res.status(err.status || 404).json({ error: 'File not found' });
  });
}));

router.delete('/:id', A.authenticate, wrap(async (req, res) => {
  const m = (await q('SELECT * FROM media WHERE id = ?', [req.params.id]))[0];
  if (!m) throw new HttpError(404, 'File not found');
  if (!(await canManage(req.user, m))) throw new HttpError(403, 'Not allowed');
  await q('DELETE FROM media WHERE id = ?', [m.id]);
  await remove(m.file);
  res.json({ ok: true });
}));

module.exports = router;
module.exports.removeFile = remove;
