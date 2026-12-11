const router = require('express').Router();
const { q } = require('../db');
const { HttpError, wrap } = require('../util');
const A = require('../auth');
const S = require('../serializers');
const { createFarmer } = require('./users');

// POST /api/auth/login  { identifier, password }  (mobile number or email)
router.post('/login', wrap(async (req, res) => {
  const id = String((req.body || {}).identifier || '').trim().toLowerCase();
  const password = String((req.body || {}).password || '');
  if (!id || !password) throw new HttpError(400, 'Enter mobile/email and password');
  const key = A.throttleKey(req, id);
  if (A.isThrottled(key)) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');

  const rows = await q('SELECT * FROM users WHERE phone = ? OR email = ? LIMIT 1', [id, id]);
  const user = rows[0];
  const ok = await A.checkPassword(password, user ? user.password_hash : A.DUMMY_HASH);
  if (!user || !ok) {
    A.noteFailure(key);
    throw new HttpError(401, 'Wrong mobile/email or password');
  }
  A.clearFailures(key);
  res.json({ token: A.signToken(user), user: S.userOut(user) });
}));

// POST /api/auth/signup  - a farmer enrols themselves
router.post('/signup', wrap(async (req, res) => {
  const user = await createFarmer(req.body, { officerId: null, enrolledBy: 'self', requirePassword: true });
  // the token lets the app upload the new farmer's profile photo straight away (the farmer still signs in normally)
  res.status(201).json({ user: S.userOut(user), token: A.signToken(user) });
}));

router.get('/me', A.authenticate, (req, res) => res.json({ user: S.userOut(req.user) }));

module.exports = router;
