const router = require('express').Router();
const { wrap } = require('../util');
const A = require('../auth');
const S = require('../serializers');
const D = require('../data');
const { currentRev } = require('../realtime');

// GET /api/sync - everything the signed-in user may see. The app calls this on start, after its own
// changes, when the server pushes "changed" over the WebSocket, and every 30s as a safety net.
router.get('/', A.authenticate, wrap(async (req, res) => {
  const rev = currentRev(); // read first: if a write lands mid-query the app just fetches once more
  const db = await D.buildDb(req.user);
  res.json({ rev, me: S.userOut(req.user), db, serverTime: new Date().toISOString() });
}));

module.exports = router;
