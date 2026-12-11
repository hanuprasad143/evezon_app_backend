const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const config = require('./config');
const { q } = require('./db');
const { HttpError, wrap } = require('./util');

const signToken = (user) => jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
const verifyToken = (token) => jwt.verify(token, config.jwtSecret);

const hashPassword = (pw) => bcrypt.hash(pw, 10);
const checkPassword = (pw, hash) => bcrypt.compare(pw, hash);
// Compared against when the account does not exist, so response time doesn't reveal valid logins.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

// Loads the current user row from the DB on every request, so role changes / deletions apply at once.
const authenticateWith = (allowQueryToken = false) => wrap(async (req, res, next) => {
  const h = req.headers.authorization || '';
  let token = h.startsWith('Bearer ') ? h.slice(7).trim() : null;
  if (!token && allowQueryToken && req.query && typeof req.query.token === 'string') {
    token = req.query.token.trim() || null;
  }
  if (!token) throw new HttpError(401, 'Please sign in');
  let payload;
  try { payload = verifyToken(token); } catch (e) { throw new HttpError(401, 'Session expired, please sign in again'); }
  const rows = await q('SELECT * FROM users WHERE id = ?', [payload.sub]);
  if (!rows[0]) throw new HttpError(401, 'Account no longer exists');
  req.user = rows[0];
  next();
});
const authenticate = authenticateWith(false);
// Image/video elements on React Native Fabric, ExoPlayer, and Web cannot reliably attach custom Authorization headers.
const authenticateMedia = authenticateWith(true);

const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : next(new HttpError(403, 'You are not allowed to do this'));

// Tiny in-memory login throttle: 10 failures / 15 min per (ip + identifier).
const attempts = new Map();
const WINDOW = 15 * 60 * 1000;
const MAX = 10;
const throttleKey = (req, id) => `${req.ip}|${id}`;
const isThrottled = (key) => {
  const a = attempts.get(key);
  if (!a) return false;
  if (Date.now() - a.first > WINDOW) { attempts.delete(key); return false; }
  return a.count >= MAX;
};
const noteFailure = (key) => {
  const a = attempts.get(key);
  if (!a || Date.now() - a.first > WINDOW) attempts.set(key, { first: Date.now(), count: 1 });
  else a.count += 1;
};
const clearFailures = (key) => attempts.delete(key);
setInterval(() => { const now = Date.now(); attempts.forEach((a, k) => now - a.first > WINDOW && attempts.delete(k)); }, WINDOW).unref();

module.exports = {
  signToken, verifyToken, hashPassword, checkPassword, DUMMY_HASH,
  authenticate, authenticateMedia, requireRole, isThrottled, noteFailure, clearFailures, throttleKey,
};
