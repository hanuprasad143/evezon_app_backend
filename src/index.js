// const http = require('http');
// const express = require('express');
// const cors = require('cors');
// const config = require('./config');
// const { pool } = require('./db');
// const { HttpError } = require('./util');
// const realtime = require('./realtime');

// const app = express();
// if (config.trustProxy) app.set('trust proxy', config.trustProxy === 'true' ? 1 : config.trustProxy);
// app.disable('x-powered-by');
// app.use(cors({ origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()) }));
// app.use(express.json({ limit: '100kb' }));

// app.get('/api/health', async (req, res) => {
//   try { await pool.query('SELECT 1'); res.json({ ok: true }); } catch (e) { res.status(503).json({ ok: false }); }
// });

// // Every successful write tells connected apps to refresh (see realtime.js).
// app.use('/api', (req, res, next) => {
//   if (req.method === 'GET' || req.path === '/auth/login') return next();
//   const json = res.json.bind(res);
//   res.json = (body) => {
//     if (res.statusCode < 400) realtime.bump();
//     return json(body);
//   };
//   next();
// });

// app.use('/api/auth', require('./routes/auth'));
// app.use('/api/sync', require('./routes/sync'));
// app.use('/api/users', require('./routes/users'));
// app.use('/api/farms', require('./routes/farms'));
// app.use('/api/crops', require('./routes/crops'));
// app.use('/api/warehouses', require('./routes/warehouses'));
// app.use('/api/grns', require('./routes/grns'));
// app.use('/api/sales', require('./routes/sales'));
// app.use('/api/requests', require('./routes/requests'));
// app.use('/api/media', require('./routes/media'));

// app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// // eslint-disable-next-line no-unused-vars
// app.use((err, req, res, next) => {
//   if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, fields: err.fields });
//   if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
//   if (err.name === 'MulterError') {
//     const msg = err.code === 'LIMIT_FILE_SIZE' ? `That file is too large (videos can be up to ${config.maxVideoMb} MB). Record a shorter clip.` : 'Upload failed. Please try again.';
//     return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: msg });
//   }
//   if (err.code === 'ER_DUP_ENTRY') {
//     const m = String(err.sqlMessage || '');
//     const field = m.includes('phone') ? 'phone' : m.includes('email') ? 'email' : null;
//     const msg = field === 'phone' ? 'This mobile is already registered' : 'Already exists';
//     return res.status(409).json({ error: msg, fields: field ? { [field]: msg } : undefined });
//   }
//   if (err.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ error: 'This record is in use and cannot be removed' });
//   console.error(err);
//   res.status(500).json({ error: config.isProd ? 'Something went wrong' : String(err.message || err) });
// });

// const server = http.createServer(app);
// realtime.attach(server);

// server.listen(config.port, () => console.log(`Evezon API listening on :${config.port} (${config.isProd ? 'production' : 'development'})`));

// const shutdown = () => {
//   server.close(() => pool.end().finally(() => process.exit(0)));
//   setTimeout(() => process.exit(1), 10000).unref();
// };
// process.on('SIGINT', shutdown);
// process.on('SIGTERM', shutdown);


const http = require('http');
const express = require('express');
const cors = require('cors');
const config = require('./config');
const { pool } = require('./db');
const { HttpError } = require('./util');
const realtime = require('./realtime');

const app = express();
if (config.trustProxy) app.set('trust proxy',1, config.trustProxy === 'true' ? 1 : config.trustProxy);
app.disable('x-powered-by');
app.use(cors({ origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()) }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', async (req, res) => {
  try { await pool.query('SELECT 1'); res.json({ ok: true }); } catch (e) { res.status(503).json({ ok: false }); }
});

// Every successful write tells connected apps to refresh (see realtime.js).
app.use('/api', (req, res, next) => {
  if (req.method === 'GET' || req.path === '/auth/login') return next();
  const json = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode < 400) realtime.bump();
    return json(body);
  };
  next();
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/sync', require('./routes/sync'));
app.use('/api/users', require('./routes/users'));
app.use('/api/farms', require('./routes/farms'));
app.use('/api/crops', require('./routes/crops'));
app.use('/api/warehouses', require('./routes/warehouses'));
app.use('/api/grns', require('./routes/grns'));
app.use('/api/sales', require('./routes/sales'));
app.use('/api/requests', require('./routes/requests'));
app.use('/api/media', require('./routes/media'));
app.use('/api/master', require('./routes/master'));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, fields: err.fields });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  if (err.name === 'MulterError') {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? `That file is too large (videos can be up to ${config.maxVideoMb} MB). Record a shorter clip.` : 'Upload failed. Please try again.';
    return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: msg });
  }
  if (err.code === 'ER_DUP_ENTRY') {
    const m = String(err.sqlMessage || '');
    const field = m.includes('phone') ? 'phone' : m.includes('email') ? 'email' : null;
    const msg = field === 'phone' ? 'This mobile is already registered' : 'Already exists';
    return res.status(409).json({ error: msg, fields: field ? { [field]: msg } : undefined });
  }
  if (err.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ error: 'This record is in use and cannot be removed' });
  console.error(err);
  res.status(500).json({ error: config.isProd ? 'Something went wrong' : String(err.message || err) });
});

const server = http.createServer(app);
realtime.attach(server);

require('./master').ensureDefaults().catch((e) => console.error('Could not load default lists (run npm run migrate):', e.message));
server.listen(config.port, () => console.log(`Evezon API listening on :${config.port} (${config.isProd ? 'production' : 'development'})`));

const shutdown = () => {
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

