const crypto = require('crypto');
const config = require('./config');

class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

const uid = (prefix) => `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: config.timezone, year: 'numeric', month: '2-digit', day: '2-digit' });
const today = () => dateFmt.format(new Date()); // YYYY-MM-DD in the business timezone
const round = (n, d = 2) => { const f = 10 ** d; return Math.round((Number(n) + Number.EPSILON) * f) / f; };

const isValidDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

// Small request-body validator. Collect errors per field, then call done().
class V {
  constructor(body) {
    this.b = body && typeof body === 'object' ? body : {};
    this.errors = {};
  }
  fail(key, msg) { if (!this.errors[key]) this.errors[key] = msg; }
  raw(key) { return this.b[key]; }

  text(key, label, { required = false, max = 255, pattern, patternMsg } = {}) {
    let v = this.b[key];
    v = v === undefined || v === null ? '' : String(v).trim();
    if (!v) { if (required) this.fail(key, `${label} is required`); return null; }
    if (v.length > max) { this.fail(key, `${label} is too long`); return null; }
    if (pattern && !pattern.test(v)) { this.fail(key, patternMsg || `${label} is invalid`); return null; }
    return v;
  }
  num(key, label, { required = false, min, max, gt } = {}) {
    const raw = this.b[key];
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      if (required) this.fail(key, `${label} is required`);
      return null;
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) { this.fail(key, `${label}: enter a valid number`); return null; }
    if (gt !== undefined && !(n > gt)) { this.fail(key, `${label} must be greater than ${gt}`); return null; }
    if (min !== undefined && n < min) { this.fail(key, `${label} must be at least ${min}`); return null; }
    if (max !== undefined && n > max) { this.fail(key, `${label} is too large`); return null; }
    return n;
  }
  date(key, label, { required = false } = {}) {
    const v = this.text(key, label, { required, max: 10 });
    if (v === null) return null;
    if (!isValidDate(v)) { this.fail(key, `${label}: use format YYYY-MM-DD`); return null; }
    return v;
  }
  oneOf(key, label, list, { required = false } = {}) {
    const v = this.text(key, label, { required, max: 100 });
    if (v === null) return null;
    if (!list.includes(v)) { this.fail(key, `${label} is not a valid option`); return null; }
    return v;
  }
  done() {
    if (Object.keys(this.errors).length) throw new HttpError(400, 'Please check the highlighted fields.', this.errors);
  }
}

const PHONE = /^\d{10}$/;

module.exports = { HttpError, uid, wrap, today, round, isValidDate, V, PHONE };
