const mysql = require('mysql2/promise');
const config = require('./config');

const pool = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
  timezone: 'Z',          // DATETIME columns are stored/read as UTC
  dateStrings: true,      // DATE -> 'YYYY-MM-DD' (no JS Date / timezone surprises)
  decimalNumbers: true,   // DECIMAL -> number instead of string
});

// DB-side timestamps (created_at / updated_at defaults) must also be UTC, whatever the MySQL server's zone is.
(pool.pool || pool).on('connection', (c) => c.query("SET time_zone = '+00:00'"));

// Run a query on the pool and return just the rows.
const q = async (sql, params) => (await pool.query(sql, params))[0];

// Run fn(conn) inside a transaction. Use `cq(conn, sql, params)` for queries inside it.
const tx = async (fn) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (e) {
    try { await conn.rollback(); } catch (_) { /* ignore */ }
    throw e;
  } finally {
    conn.release();
  }
};
const cq = async (conn, sql, params) => (await conn.query(sql, params))[0];

module.exports = { pool, q, tx, cq };
