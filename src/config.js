const path = require('path');
const backendRoot = path.join(__dirname, '..');
require('dotenv').config({ path: path.join(backendRoot, '.env') });

const env = process.env;
const isProd = env.NODE_ENV === 'production';

const config = {
  isProd,
  port: Number(env.PORT) || 4000,
  jwtSecret: env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: env.JWT_EXPIRES_IN || '30d',
  timezone: env.APP_TIMEZONE || 'Asia/Kolkata', // used for "today" on receipts, payments, status history
  corsOrigin: env.CORS_ORIGIN || '*',
  trustProxy: env.TRUST_PROXY || '',
  // Photos / videos are stored here (use an absolute path on a persistent disk in production).
  uploadDir: env.UPLOAD_DIR ? path.resolve(backendRoot, env.UPLOAD_DIR) : path.join(backendRoot, 'uploads'),
  maxVideoMb: Number(env.MAX_VIDEO_MB) || 80,
  maxImageMb: Number(env.MAX_IMAGE_MB) || 15,
  db: {
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'evezon',
  },
};

if (isProd && (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || env.JWT_SECRET.startsWith('change-me'))) {
  console.error('FATAL: set JWT_SECRET to a random string of 32+ characters in production.');
  process.exit(1);
}
if (!isProd && !env.JWT_SECRET) {
  console.warn('WARN: JWT_SECRET is not set - using an insecure development secret.');
}

module.exports = config;
