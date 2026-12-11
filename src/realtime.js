// Push "something changed" to connected apps over WebSocket; the app then re-fetches /api/sync.
// Each app only ever receives a revision number - never data - so nothing leaks across roles.
const { WebSocketServer } = require('ws');
const { verifyToken } = require('./auth');

let rev = Date.now(); // monotonic across restarts
let wss = null;
let timer = null;

const currentRev = () => rev;

function broadcast() {
  if (!wss) return;
  const msg = JSON.stringify({ type: 'changed', rev });
  wss.clients.forEach((ws) => { if (ws.readyState === 1) ws.send(msg); });
}

// Call after every successful write. Several writes within 50ms are sent as one message.
function bump() {
  rev += 1;
  clearTimeout(timer);
  timer = setTimeout(broadcast, 50);
}

function attach(server) {
  wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch (e) { return socket.destroy(); }
    if (url.pathname !== '/ws') return socket.destroy();
    try {
      verifyToken(url.searchParams.get('token') || '');
    } catch (e) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('error', () => {});
    ws.send(JSON.stringify({ type: 'hello', rev }));
  });

  // Drop half-open connections (phones losing signal) every 30s.
  const hb = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (!ws.isAlive) return ws.terminate();
      ws.isAlive = false;
      try { ws.ping(); } catch (e) { /* ignore */ }
    });
  }, 30000);
  hb.unref();
  return wss;
}

module.exports = { attach, bump, currentRev };
