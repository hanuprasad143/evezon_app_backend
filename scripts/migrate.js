// // Creates the database (if missing) and all tables. Safe to run repeatedly.
// const fs = require('fs');
// const path = require('path');
// const mysql = require('mysql2/promise');
// const config = require('../src/config');

// (async () => {
//   const { database, ...conn } = config.db;
//   if (!/^[A-Za-z0-9_]+$/.test(database)) throw new Error('DB_NAME may only contain letters, digits and underscore');
//   const c = await mysql.createConnection({ ...conn, multipleStatements: true });
//   await c.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
//   await c.query(`USE \`${database}\``);
//   await c.query(fs.readFileSync(path.join(__dirname, '../sql/schema.sql'), 'utf8'));
//   await c.end();
//   console.log(`Database "${database}" is ready.`);
// })().catch((e) => { console.error('Migration failed:', e.message); process.exit(1); });


// Creates the database (if missing) and all tables. Safe to run repeatedly.
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../src/config');

(async () => {
  const { database, ...conn } = config.db;
  if (!/^[A-Za-z0-9_]+$/.test(database)) throw new Error('DB_NAME may only contain letters, digits and underscore');
  const c = await mysql.createConnection({ ...conn, multipleStatements: true });
  await c.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await c.query(`USE \`${database}\``);
  await c.query(fs.readFileSync(path.join(__dirname, '../sql/schema.sql'), 'utf8'));
  await c.end();
  await require('../src/master').ensureDefaults();
  await require('../src/db').pool.end();
  console.log(`Database "${database}" is ready.`);
})().catch((e) => { console.error('Migration failed:', e.message); process.exit(1); });

