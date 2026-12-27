const { DISABLE_REGISTRATION } = require('../config');
const { cleanStr, validEmail } = require('../validation');
const {
  uniqueInviteCode,
  generateSpaceId,
  hashPassword,
  verifyPassword,
  needsRehash,
  checkRateLimit,
  isRateLimited,
  json,
  readBody
} = require('../security');
const { seedDemoData } = require('../demo');
const { createSession, getAuthUser, sessionCookie } = require('../session');
const { closeStreams } = require('../live');

async function authRoutes({ req, res, p, ip, store }) {
  // GET /api/auth/me
  if (p === '/api/auth/me' && req.method === 'GET') {
    const user = await getAuthUser(store, req);
    if (!user) return json(res, 200, { authenticated: false, user: null, registrationDisabled: DISABLE_REGISTRATION });
    return json(res, 200, {
      authenticated: true,
      registrationDisabled: DISABLE_REGISTRATION,
      user: { id: user.id, name: user.name, email: user.email }
    });
  }

  // POST /api/auth/register
  if (p === '/api/auth/register' && req.method === 'POST') {
    if (DISABLE_REGISTRATION) {
      return json(res, 403, { error: 'New account registration is disabled' });
    }
    if (!checkRateLimit('register', ip, 10, 15 * 60 * 1000)) {
      return json(res, 429, { error: 'Too many registration attempts. Please try again later.' });
    }
    const b = await readBody(req, 4096);
    const name = cleanStr(b.name, 50);
    const email = cleanStr(b.email, 120).toLowerCase();
    const password = String(b.password || '');

    if (!name) return json(res, 400, { error: 'Please enter your name' });
    if (!validEmail(email)) return json(res, 400, { error: 'Please enter a valid email address' });
    if (password.length < 8) return json(res, 400, { error: 'Password must be at least 8 characters' });
    if (password.length > 128) return json(res, 400, { error: 'Password is too long' });

    if (await store.getUserByEmail(email)) {
      return json(res, 409, { error: 'An account with this email already exists' });
    }

    const now = new Date().toISOString();
    const createdUser = await store.createUser({ name, email, passwordHash: await hashPassword(password), createdAt: now });
    const spId = generateSpaceId();
    await store.createSpace({
      id: spId,
      name: 'My Calendar',
      color: '#1f6f54',
      type: 'personal',
      members: [],
      ownerId: createdUser.id,
      inviteCode: await uniqueInviteCode(store),
      createdAt: now
    });
    await seedDemoData(store, spId);

    const token = await createSession(store, createdUser.id);
    return json(
      res,
      201,
      { authenticated: true, user: createdUser },
      sessionCookie(req, token)
    );
  }

  // POST /api/auth/login
  if (p === '/api/auth/login' && req.method === 'POST') {
    if (!checkRateLimit('login', ip, 12, 15 * 60 * 1000)) {
      return json(res, 429, { error: 'Too many login attempts. Please try again in 15 minutes.' });
    }
    const b = await readBody(req, 4096);
    const email = cleanStr(b.email, 120).toLowerCase();
    const password = String(b.password || '');

    // Per-account cap on failures, for guessing spread over many addresses
    if (isRateLimited('login-fail', email, 50)) {
      return json(res, 429, { error: 'Too many login attempts. Please try again in 15 minutes.' });
    }

    const user = await store.getUserByEmail(email);
    if (!(await verifyPassword(password, user ? user.password_hash : null))) {
      checkRateLimit('login-fail', email, 50, 15 * 60 * 1000);
      return json(res, 401, { error: 'Invalid email or password' });
    }
    if (needsRehash(user.password_hash)) {
      await store.updateUserPassword(user.id, await hashPassword(password));
    }

    const token = await createSession(store, user.id);
    return json(
      res,
      200,
      { authenticated: true, user: { id: user.id, name: user.name, email: user.email } },
      sessionCookie(req, token)
    );
  }

  // POST /api/auth/logout
  if (p === '/api/auth/logout' && req.method === 'POST') {
    const user = await getAuthUser(store, req);
    if (user) {
      await store.deleteSession(user.tokenHash);
      closeStreams((c) => c.tokenHash === user.tokenHash);
    }
    return json(
      res,
      200,
      { ok: true },
      sessionCookie(req, '', 0)
    );
  }

  // POST /api/auth/password (change own password & revoke other sessions)
  if (p === '/api/auth/password' && req.method === 'POST') {
    if (!checkRateLimit('password', ip, 8, 15 * 60 * 1000)) {
      return json(res, 429, { error: 'Too many password change attempts. Please try again later.' });
    }
    const sessionUser = await getAuthUser(store, req);
    if (!sessionUser) return json(res, 401, { error: 'Authentication required' });
    const b = await readBody(req, 4096);
    const currentPassword = String(b.currentPassword || '');
    const newPassword = String(b.newPassword || '');
    if (newPassword.length < 8) return json(res, 400, { error: 'New password must be at least 8 characters' });
    if (newPassword.length > 128) return json(res, 400, { error: 'New password is too long' });
    if (currentPassword === newPassword) return json(res, 400, { error: 'New password must differ from current password' });

    const fullUser = await store.getUserById(sessionUser.id);
    if (!fullUser || !(await verifyPassword(currentPassword, fullUser.password_hash))) {
      return json(res, 401, { error: 'Current password is incorrect' });
    }

    await store.updateUserPassword(fullUser.id, await hashPassword(newPassword));
    await store.deleteOtherSessions(fullUser.id, sessionUser.tokenHash);
    closeStreams((c) => c.userId === fullUser.id && c.tokenHash !== sessionUser.tokenHash);
    return json(res, 200, { ok: true });
  }

  // DELETE /api/auth/account (delete own account together with the calendars it owns)
  if (p === '/api/auth/account' && req.method === 'DELETE') {
    if (!checkRateLimit('password', ip, 8, 15 * 60 * 1000)) {
      return json(res, 429, { error: 'Too many attempts. Please try again later.' });
    }
    const sessionUser = await getAuthUser(store, req);
    if (!sessionUser) return json(res, 401, { error: 'Authentication required' });
    const b = await readBody(req, 4096);
    const fullUser = await store.getUserById(sessionUser.id);
    if (!fullUser || !(await verifyPassword(String(b.password || ''), fullUser.password_hash))) {
      return json(res, 401, { error: 'Password is incorrect' });
    }
    const owned = (await store.listUserSpaces(fullUser.id)).filter((sp) => sp.role === 'owner');
    await store.deleteUser(fullUser.id);
    closeStreams((c) => c.userId === fullUser.id);
    for (const sp of owned) closeStreams(() => true, sp.id);
    return json(res, 200, { ok: true }, sessionCookie(req, '', 0));
  }
}

module.exports = { authRoutes };
