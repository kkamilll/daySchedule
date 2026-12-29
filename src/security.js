const crypto = require('crypto');
const net = require('net');
const { promisify } = require('util');
const { CLIENT_IP_HEADER } = require('./config');

const scrypt = promisify(crypto.scrypt);

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "style-src-attr 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join('; ');

const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': CSP
};

function generateCode(len = 12) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
  return out;
}

async function uniqueInviteCode(store) {
  let code = generateCode();
  while (await store.inviteCodeExists(code)) code = generateCode();
  return code;
}

function generateSpaceId() {
  return 'sp_' + crypto.randomBytes(8).toString('hex');
}

function generateHabitId() {
  return 'h_' + crypto.randomBytes(6).toString('hex');
}

// scrypt parameters follow the OWASP password storage recommendation
const SCRYPT = { N: 2 ** 15, r: 8, p: 3 };
const scryptOptions = ({ N, r, p }) => ({ N, r, p, maxmem: 256 * N * r });

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await scrypt(String(password), salt, 64, scryptOptions(SCRYPT));
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt}$${hash.toString('hex')}`;
}

// Accepts the current format and the older "salt:hash" one (Node's default scrypt cost)
function parseHash(stored) {
  const str = String(stored || '');
  const parts = str.split('$');
  if (parts.length === 6 && parts[0] === 'scrypt') {
    return { params: { N: +parts[1], r: +parts[2], p: +parts[3] }, salt: parts[4], hex: parts[5] };
  }
  const legacy = str.split(':');
  if (legacy.length === 2) return { params: { N: 16384, r: 8, p: 1 }, salt: legacy[0], hex: legacy[1] };
  return null;
}

const needsRehash = (stored) =>
  !String(stored).startsWith(`scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$`);

async function verifyPassword(password, stored) {
  const parsed = parseHash(stored);
  // Unknown accounts still cost one hash, so response time does not reveal which emails exist
  const { params, salt, hex } = parsed || { params: SCRYPT, salt: 'no-such-account', hex: '' };
  const derived = await scrypt(String(password), salt, 64, scryptOptions(params));
  const expected = Buffer.from(hex, 'hex');
  if (!parsed || derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function sha256(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

function isHttps(req) {
  return req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket && req.socket.encrypted);
}

function headersFor(req, extra = {}) {
  const h = { ...SEC_HEADERS, ...extra };
  if (isHttps(req)) {
    h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  return h;
}

function checkSameOrigin(req) {
  const host = String(req.headers.host || '').toLowerCase();
  if (!host) return true;
  const origin = req.headers.origin;
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === host;
    } catch {
      return false;
    }
  }
  const referer = req.headers.referer;
  if (referer) {
    try {
      return new URL(referer).host.toLowerCase() === host;
    } catch {
      return false;
    }
  }
  return true;
}

// One IPv6 user usually has a whole /64 network, so limits must count the network, not the address
function rateLimitIp(ip) {
  if (!net.isIPv6(ip) || ip.includes('.')) return ip;
  const [head, tail] = ip.split('%')[0].split('::');
  const groups = head.split(':').filter(Boolean);
  if (tail !== undefined) {
    const end = tail.split(':').filter(Boolean);
    while (groups.length + end.length < 8) groups.push('0');
    groups.push(...end);
  }
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`;
}

// X-Forwarded-For is client-controlled, so it is ignored unless a trusted header is configured
function getClientIp(req) {
  const value = CLIENT_IP_HEADER && req.headers[CLIENT_IP_HEADER];
  if (typeof value === 'string' && value.trim()) {
    return rateLimitIp(value.split(',').pop().trim().slice(0, 64));
  }
  return rateLimitIp((req.socket && req.socket.remoteAddress) || 'unknown');
}

const rateBuckets = new Map();
function checkRateLimit(bucket, ip, maxHits, windowMs) {
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  let entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + windowMs };
    rateBuckets.set(key, entry);
  }
  entry.count++;
  return entry.count <= maxHits;
}

function isRateLimited(bucket, id, maxHits) {
  const entry = rateBuckets.get(`${bucket}:${id}`);
  return Boolean(entry && Date.now() <= entry.resetAt && entry.count >= maxHits);
}

function purgeRateLimits(now = Date.now()) {
  for (const [k, v] of rateBuckets.entries()) {
    if (now > v.resetAt) rateBuckets.delete(k);
  }
}

const json = (res, code, data, extraHeaders = {}) => {
  res.writeHead(code, headersFor(res.req, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  }));
  res.end(JSON.stringify(data));
};

const httpError = (status, message) => Object.assign(new Error(message), { status });

const readBody = (req, maxBytes = 65536) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        chunks.length = 0;
        reject(httpError(413, 'Payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (size > maxBytes) return;
      if (!size) return resolve({});
      // Cross-site HTML forms cannot send this content type
      if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) {
        return reject(httpError(415, 'Expected application/json'));
      }
      let parsed;
      try {
        parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        return reject(httpError(400, 'Invalid JSON'));
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return reject(httpError(400, 'Invalid JSON object'));
      }
      resolve(parsed);
    });
    req.on('error', reject);
  });

module.exports = {
  CSP,
  uniqueInviteCode,
  generateSpaceId,
  generateHabitId,
  hashPassword,
  verifyPassword,
  needsRehash,
  sha256,
  isHttps,
  headersFor,
  checkSameOrigin,
  rateLimitIp,
  getClientIp,
  checkRateLimit,
  isRateLimited,
  purgeRateLimits,
  json,
  readBody
};
