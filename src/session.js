const crypto = require('crypto');
const { SESSION_TTL_SEC, COOKIE_NAME } = require('./config');
const { sha256, isHttps } = require('./security');

const COOKIE_PATTERN = new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([a-f0-9]{64})(?:;|$)`);

function sessionCookie(req, token, maxAge = SESSION_TTL_SEC) {
  const secure = isHttps(req) ? '; Secure' : '';
  return { 'Set-Cookie': `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}` };
}

// The browser keeps the raw token, the database only its hash
async function createSession(store, userId) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  await store.createSession({
    tokenHash: sha256(rawToken),
    userId,
    expiresAt: Date.now() + SESSION_TTL_SEC * 1000,
    createdAt: new Date().toISOString()
  });
  return rawToken;
}

async function getAuthUser(store, req) {
  const match = (req.headers.cookie || '').match(COOKIE_PATTERN);
  if (!match) return null;
  const tokenHash = sha256(match[1]);
  const row = await store.getSessionUser(tokenHash);
  if (!row) return null;
  if (row.expiresAt < Date.now()) {
    await store.deleteSession(tokenHash);
    return null;
  }
  return { id: row.id, name: row.name, email: row.email, tokenHash };
}

module.exports = { sessionCookie, createSession, getAuthUser };
