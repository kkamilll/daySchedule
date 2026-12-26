const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createStore } = require('./src/db');
const {
  PORT,
  HOST,
  MONGO_URI,
  DISABLE_REGISTRATION,
  DB_PATH,
  PUBLIC_DIR,
  SESSION_TTL_SEC,
  COOKIE_NAME,
  MAX_SSE_PER_SPACE,
  SSE_MAX_AGE_MS,
  MAX_RANGE_DAYS,
  MAX_BACKUP_BYTES,
  MAX_HISTORY_PER_ENTRY,
  MAX_ACCOUNTS_PER_SPACE,
  MAX_SPACES_PER_USER,
  MAX_ITEMS_PER_DAY,
  MAX_ITEMS_PER_SPACE,
  MAX_DATES_PER_SPACE,
  MAX_HABITS_PER_SPACE,
  MAX_ROUTINES_PER_SPACE
} = require('./src/config');
const {
  VALID_COLORS,
  VALID_CATEGORIES,
  VALID_REPEATS,
  VALID_SPACE_TYPES,
  cleanStr,
  validEmail,
  validDate,
  validDayOfMonth,
  validTime,
  validHex,
  validIsoDate,
  cleanMembers,
  toIsoDate,
  offsetIsoDate,
  rangeDays,
  cleanPastDates,
  expandRecurringItems,
  computeRoutineStreak
} = require('./src/validation');
const {
  generateCode,
  generateSpaceId,
  generateHabitId,
  hashPassword,
  verifyPassword,
  needsRehash,
  sha256,
  isHttps,
  headersFor,
  checkSameOrigin,
  getClientIp,
  checkRateLimit,
  isRateLimited,
  purgeRateLimits,
  json,
  readBody
} = require('./src/security');
const { hasDemoData, seedDemoData, clearDemoData } = require('./src/demo');

let store = null;

// Live sync (SSE) clients per space: spaceId -> Set<{ res, userId, tokenHash }>
const sseClients = new Map();

function broadcast(spaceId, payload = {}) {
  const msg = `event: update\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients.get(spaceId) || []) client.res.write(msg);
}

// Access is checked when a stream opens, so streams must be closed when access is withdrawn
function closeStreams(match, onlySpaceId = null) {
  for (const [spaceId, clients] of sseClients) {
    if (onlySpaceId && spaceId !== onlySpaceId) continue;
    for (const client of clients) {
      if (!match(client)) continue;
      clients.delete(client); // no more writes after end()
      client.res.end();
    }
  }
}

function sessionCookie(req, token, maxAge = SESSION_TTL_SEC) {
  const secure = isHttps(req) ? '; Secure' : '';
  return { 'Set-Cookie': `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}` };
}

async function uniqueInviteCode() {
  let code = generateCode(12);
  while (await store.inviteCodeExists(code)) code = generateCode(12);
  return code;
}

async function createSession(userId) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(rawToken);
  const expiresAt = Date.now() + SESSION_TTL_SEC * 1000;
  await store.createSession({ tokenHash, userId, expiresAt, createdAt: new Date().toISOString() });
  return rawToken;
}

async function getAuthUser(req) {
  const rawCookie = req.headers.cookie || '';
  const match = rawCookie.match(/(?:^|;\s*)ds_sid=([a-f0-9]{64})(?:;|$)/);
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

setInterval(() => {
  const now = Date.now();
  purgeRateLimits(now);
  if (store) {
    store.purgeExpiredSessions(now).catch(() => {});
  }
}, 15 * 60 * 1000).unref();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

const server = http.createServer(async (req, res) => {
  try {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return json(res, 400, { error: 'Invalid URL' });
    }
    const p = url.pathname;
    const ip = getClientIp(req);

    // Healthcheck for hosting platforms
    if (p === '/api/health' && req.method === 'GET') {
      return json(res, 200, { ok: true, db: store.kind });
    }

    // CSRF protection for state-changing requests
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method) && !checkSameOrigin(req)) {
      return json(res, 403, { error: 'Invalid request origin' });
    }

    // GET /api/auth/me
    if (p === '/api/auth/me' && req.method === 'GET') {
      const user = await getAuthUser(req);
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
        inviteCode: await uniqueInviteCode(),
        createdAt: now
      });
      await seedDemoData(store, spId);

      const token = await createSession(createdUser.id);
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

      const token = await createSession(user.id);
      return json(
        res,
        200,
        { authenticated: true, user: { id: user.id, name: user.name, email: user.email } },
        sessionCookie(req, token)
      );
    }

    // POST /api/auth/logout
    if (p === '/api/auth/logout' && req.method === 'POST') {
      const user = await getAuthUser(req);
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
      const sessionUser = await getAuthUser(req);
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
      const sessionUser = await getAuthUser(req);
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

    // All remaining /api/* endpoints require authentication
    let authUser = null;
    if (p.startsWith('/api/')) {
      if (!checkRateLimit('api', ip, 1200, 60 * 1000)) {
        return json(res, 429, { error: 'Too many requests. Please slow down.' });
      }
      authUser = await getAuthUser(req);
      if (!authUser) {
        return json(res, 401, { error: 'Authentication required' });
      }
      if (!checkRateLimit('api-user', authUser.id, 300, 60 * 1000)) {
        return json(res, 429, { error: 'Too many requests. Please slow down.' });
      }
    }

    // GET /api/spaces
    if (p === '/api/spaces' && req.method === 'GET') {
      return json(res, 200, await store.listUserSpaces(authUser.id));
    }

    // POST /api/spaces
    if (p === '/api/spaces' && req.method === 'POST') {
      const b = await readBody(req);
      const name = cleanStr(b.name, 60);
      if (!name) return json(res, 400, { error: 'Name is required' });
      const userSpaces = await store.listUserSpaces(authUser.id);
      if (userSpaces.length >= MAX_SPACES_PER_USER) {
        return json(res, 400, { error: `Maximum of ${MAX_SPACES_PER_USER} calendars per account reached` });
      }
      const color = validHex(b.color) ? b.color : '#1f6f54';
      const type = VALID_SPACE_TYPES.has(b.type) ? b.type : 'personal';
      const members = cleanMembers(b.members);

      const spId = generateSpaceId();
      const inviteCode = await uniqueInviteCode();
      const now = new Date().toISOString();
      await store.createSpace({ id: spId, name, color, type, members, ownerId: authUser.id, inviteCode, createdAt: now });
      return json(res, 201, await store.getAuthorizedSpace(spId, authUser.id));
    }

    // POST /api/spaces/join
    if (p === '/api/spaces/join' && req.method === 'POST') {
      if (!checkRateLimit('join', ip, 15, 15 * 60 * 1000)) {
        return json(res, 429, { error: 'Too many join attempts. Please try again later.' });
      }
      const b = await readBody(req, 2048);
      const inviteCode = cleanStr(b.code, 32).toUpperCase();
      if (!inviteCode) return json(res, 400, { error: 'Please enter an invite code' });

      const spaceId = await store.getSpaceIdByInviteCode(inviteCode);
      if (!spaceId) {
        return json(res, 404, { error: 'Invalid or expired invite code' });
      }

      const joined = await store.listUserSpaces(authUser.id);
      if (!joined.some((sp) => sp.id === spaceId)) {
        if (joined.length >= MAX_SPACES_PER_USER) {
          return json(res, 400, { error: `Maximum of ${MAX_SPACES_PER_USER} calendars per account reached` });
        }
        if ((await store.countSpaceMembers(spaceId)) >= MAX_ACCOUNTS_PER_SPACE) {
          return json(res, 400, { error: 'This calendar has reached its member limit' });
        }
      }
      await store.addSpaceMember(spaceId, authUser.id, 'member', new Date().toISOString());
      broadcast(spaceId, { kind: 'space' });
      return json(res, 200, await store.getAuthorizedSpace(spaceId, authUser.id));
    }

    // Space-scoped routes: /api/spaces/:code/...
    const spaceMatch = p.match(/^\/api\/spaces\/([A-Za-z0-9_-]{2,40})(\/.*)?$/);
    if (spaceMatch) {
      const code = spaceMatch[1];
      const sub = spaceMatch[2] || '';

      // Single access gate: every route below runs only for members of this calendar
      const space = await store.getAuthorizedSpace(code, authUser.id);
      if (!space) return json(res, 404, { error: 'Access denied or calendar not found' });

      if (sub === '' && req.method === 'GET') {
        const demo = await hasDemoData(store, code);
        return json(res, 200, { ...space, hasDemoData: demo });
      }

      if (sub === '' && req.method === 'DELETE') {
        if (space.role !== 'owner') {
          return json(res, 403, { error: 'Only the owner can delete this calendar' });
        }
        const userSpaces = await store.listUserSpaces(authUser.id);
        if (userSpaces.length <= 1) {
          return json(res, 400, { error: 'You cannot delete your only remaining calendar' });
        }
        await store.deleteSpace(code);
        closeStreams(() => true, code);
        return json(res, 200, { ok: true });
      }

      if (sub === '/import' && req.method === 'POST') {
        if (space.role !== 'owner') {
          return json(res, 403, { error: 'Only the owner can import backups' });
        }
        const b = await readBody(req, MAX_BACKUP_BYTES);
        const nowIso = new Date().toISOString();
        const imported = { items: 0, dates: 0, habits: 0, routines: 0 };

        if (Array.isArray(b.items)) {
          const existingItems = await store.getAllItems(code);
          const itemKey = (i) => `${i.date}|${i.title.toLowerCase()}|${i.time || ''}`;
          const seen = new Set(existingItems.map(itemKey));
          let totalCount = existingItems.length;
          for (const raw of b.items) {
            if (totalCount >= MAX_ITEMS_PER_SPACE) break;
            const title = cleanStr(raw && raw.title, 200);
            const date = cleanStr(raw && raw.date, 10);
            const time = cleanStr(raw && raw.time, 5);
            if (!title || !validDate(date) || !validTime(time)) continue;
            const k = `${date}|${title.toLowerCase()}|${time}`;
            if (seen.has(k)) continue;
            seen.add(k);
            const color = VALID_COLORS.has(raw.color) ? raw.color : 'default';
            const notes = cleanStr(raw.notes, 400);
            const assignee = cleanStr(raw.assignee, 30);
            const repeat = VALID_REPEATS.has(raw.repeat) ? raw.repeat : 'none';
            const created = await store.createItem(code, { date, title, time, color, notes, assignee, repeat, createdAt: nowIso });
            if (raw.done && repeat === 'none') {
              await store.updateItem(code, created.id, { date, title, time, color, notes, assignee, repeat, done: true });
            }
            if (repeat !== 'none') {
              await store.addCompletions(created.id, cleanPastDates(raw.completedDates, MAX_HISTORY_PER_ENTRY));
            }
            totalCount++;
            imported.items++;
          }
        }

        if (Array.isArray(b.dates)) {
          const existingDates = await store.listDates(code);
          const seen = new Set(existingDates.map((d) => `${d.title.toLowerCase()}|${d.month}|${d.day}`));
          let totalCount = existingDates.length;
          for (const raw of b.dates) {
            if (totalCount >= MAX_DATES_PER_SPACE) break;
            const title = cleanStr(raw && raw.title, 120);
            const month = Number(raw && raw.month);
            const day = Number(raw && raw.day);
            const year = raw && raw.year !== undefined && raw.year !== '' && raw.year !== null ? Number(raw.year) : null;
            if (!title || !Number.isInteger(month) || month < 1 || month > 12) continue;
            if (year !== null && (!Number.isInteger(year) || year < 1900 || year > 2150)) continue;
            if (!validDayOfMonth(month, day, year)) continue;
            const k = `${title.toLowerCase()}|${month}|${day}`;
            if (seen.has(k)) continue;
            seen.add(k);
            const category = VALID_CATEGORIES.has(raw.category) ? raw.category : 'birthday';
            const recurring = raw.recurring !== false;
            const notes = cleanStr(raw.notes, 400);
            await store.createDate(code, { title, category, month, day, year, recurring, notes, createdAt: nowIso });
            totalCount++;
            imported.dates++;
          }
        }

        if (Array.isArray(b.habits)) {
          const existingHabits = await store.listHabits(code);
          const seen = new Set(existingHabits.map((h) => h.name.toLowerCase()));
          let totalCount = existingHabits.length;
          for (const raw of b.habits) {
            if (totalCount >= MAX_HABITS_PER_SPACE) break;
            const name = cleanStr(raw && raw.name, 100);
            if (!name || seen.has(name.toLowerCase())) continue;
            seen.add(name.toLowerCase());
            const icon = cleanStr((raw && raw.icon) || '⚡', 12) || '⚡';
            const color = validHex(raw && raw.color) ? raw.color : '#10b981';
            const startDate = validIsoDate(raw && raw.startDate) ? new Date(raw.startDate).toISOString() : nowIso;
            const resetHistory = (Array.isArray(raw.resetHistory) ? raw.resetHistory : [])
              .filter((r) => r && validIsoDate(r.date))
              .slice(-MAX_HISTORY_PER_ENTRY)
              .map((r) => ({ date: new Date(r.date).toISOString() }));
            await store.createHabit(code, { id: generateHabitId(), name, icon, color, startDate, resetHistory, createdAt: nowIso });
            totalCount++;
            imported.habits++;
          }
        }

        if (Array.isArray(b.routines)) {
          const existingRoutines = await store.listRoutines(code);
          const seen = new Set(existingRoutines.map((r) => r.title.toLowerCase()));
          let totalCount = existingRoutines.length;
          for (const raw of b.routines) {
            if (totalCount >= MAX_ROUTINES_PER_SPACE) break;
            const title = cleanStr(raw && raw.title, 80);
            if (!title || seen.has(title.toLowerCase())) continue;
            seen.add(title.toLowerCase());
            const icon = cleanStr((raw && raw.icon) || '💧', 12) || '💧';
            const color = validHex(raw && raw.color) ? raw.color : '#1f6f54';
            const created = await store.createRoutine(code, { title, icon, color, createdAt: nowIso });
            await store.addRoutineLogs(created.id, cleanPastDates(raw.logs, MAX_HISTORY_PER_ENTRY));
            totalCount++;
            imported.routines++;
          }
        }

        broadcast(code, { kind: 'import' });
        return json(res, 200, { ok: true, imported });
      }

      if (sub === '/demo' && req.method === 'POST') {
        if (space.role !== 'owner') {
          return json(res, 403, { error: 'Only the owner can load sample data' });
        }
        await seedDemoData(store, code);
        broadcast(code, { kind: 'demo' });
        return json(res, 200, { ok: true, hasDemoData: true });
      }

      if (sub === '/demo' && req.method === 'DELETE') {
        if (space.role !== 'owner') {
          return json(res, 403, { error: 'Only the owner can delete sample data' });
        }
        await clearDemoData(store, code);
        broadcast(code, { kind: 'demo' });
        return json(res, 200, { ok: true, hasDemoData: false });
      }

      if (sub === '' && req.method === 'PATCH') {
        if (space.role !== 'owner') {
          return json(res, 403, { error: 'Only the owner can edit calendar settings' });
        }
        const b = await readBody(req);
        const name = b.name !== undefined ? cleanStr(b.name, 60) : space.name;
        const color = validHex(b.color) ? b.color : space.color;
        const type = VALID_SPACE_TYPES.has(b.type) ? b.type : space.type;
        const members = b.members !== undefined ? cleanMembers(b.members) : space.members;
        if (!name) return json(res, 400, { error: 'Name is required' });
        await store.updateSpace(code, { name, color, type, members });
        broadcast(code, { kind: 'space' });
        return json(res, 200, await store.getAuthorizedSpace(code, authUser.id));
      }

      if (sub === '/rotate-invite' && req.method === 'POST') {
        if (space.role !== 'owner') {
          return json(res, 403, { error: 'Only the owner can rotate the invite code' });
        }
        const nextCode = await uniqueInviteCode();
        await store.updateSpaceInviteCode(code, nextCode);
        return json(res, 200, { inviteCode: nextCode });
      }

      if (sub === '/leave' && req.method === 'POST') {
        if (space.role === 'owner') {
          return json(res, 400, { error: 'The owner cannot leave their own calendar' });
        }
        await store.removeSpaceMember(code, authUser.id);
        closeStreams((c) => c.userId === authUser.id, code);
        broadcast(code, { kind: 'space' });
        return json(res, 200, { ok: true });
      }

      const kickMatch = sub.match(/^\/users\/(\d+)$/);
      if (kickMatch && req.method === 'DELETE') {
        if (space.role !== 'owner') {
          return json(res, 403, { error: 'Only the owner can remove members' });
        }
        const targetUid = Number(kickMatch[1]);
        if (targetUid === authUser.id) {
          return json(res, 400, { error: 'You cannot remove yourself' });
        }
        await store.removeSpaceMember(code, targetUid);
        // The removed person knows the old code, so it must not let them back in
        await store.updateSpaceInviteCode(code, await uniqueInviteCode());
        closeStreams((c) => c.userId === targetUid, code);
        broadcast(code, { kind: 'space' });
        return json(res, 200, { ok: true });
      }

      // SSE GET /api/spaces/:code/stream
      if (sub === '/stream' && req.method === 'GET') {
        if (!sseClients.has(code)) sseClients.set(code, new Set());
        const clients = sseClients.get(code);
        if (clients.size >= MAX_SSE_PER_SPACE) {
          return json(res, 429, { error: 'Too many active connections' });
        }
        res.writeHead(200, headersFor(req, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no'
        }));
        res.write('event: connected\ndata: {"ok":true}\n\n');
        const client = { res, userId: authUser.id, tokenHash: authUser.tokenHash };
        clients.add(client);
        res.on('error', () => clients.delete(client));
        const ping = setInterval(() => { if (clients.has(client)) res.write(': ping\n\n'); }, 25000);
        // The browser reconnects by itself, which re-checks the session
        const expiry = setTimeout(() => closeStreams((c) => c === client, code), SSE_MAX_AGE_MS);
        res.on('close', () => {
          clearInterval(ping);
          clearTimeout(expiry);
          clients.delete(client);
          if (clients.size === 0 && sseClients.get(code) === clients) sseClients.delete(code);
        });
        return;
      }

      // ITEMS
      if (sub === '/items' && req.method === 'GET') {
        const from = url.searchParams.get('from');
        const to = url.searchParams.get('to');
        let result;
        if (from !== null || to !== null) {
          if (!validDate(from) || !validDate(to) || from > to || rangeDays(from, to) > MAX_RANGE_DAYS) {
            return json(res, 400, { error: `Invalid date range (max ${MAX_RANGE_DAYS} days)` });
          }
          const { singleRows, recurringRows, completedSet } = await store.getItemsForRange(code, from, to);
          result = [...singleRows, ...expandRecurringItems(recurringRows, completedSet, from, to)];
        } else {
          result = await store.getAllItems(code);
        }
        result.sort((a, b) => {
          if (a.date !== b.date) return a.date.localeCompare(b.date);
          if (a.done !== b.done) return a.done ? 1 : -1;
          if ((a.time === '') !== (b.time === '')) return a.time === '' ? 1 : -1;
          if (a.time !== b.time) return a.time.localeCompare(b.time);
          return a.id - b.id;
        });
        return json(res, 200, result);
      }

      if (sub === '/items' && req.method === 'POST') {
        const b = await readBody(req);
        const title = cleanStr(b.title, 200);
        const date = cleanStr(b.date, 10);
        const time = cleanStr(b.time, 5);
        const color = VALID_COLORS.has(b.color) ? b.color : 'default';
        const notes = cleanStr(b.notes, 400);
        const assignee = cleanStr(b.assignee, 30);
        const repeat = VALID_REPEATS.has(b.repeat) ? b.repeat : 'none';

        if (!title) return json(res, 400, { error: 'Title required' });
        if (!validDate(date)) return json(res, 400, { error: 'Invalid date' });
        if (!validTime(time)) return json(res, 400, { error: 'Invalid time' });

        // Prevent duplicate task on the same day with same title & time
        const existingDay = await store.getItemsForRange(code, date, date);
        if (existingDay.singleRows.length >= MAX_ITEMS_PER_DAY) {
          return json(res, 400, { error: `Daily task limit (${MAX_ITEMS_PER_DAY}) reached for this date` });
        }
        const allSpaceItems = await store.getAllItems(code);
        if (allSpaceItems.length >= MAX_ITEMS_PER_SPACE) {
          return json(res, 400, { error: `Calendar task limit (${MAX_ITEMS_PER_SPACE}) reached` });
        }
        const dupItem = existingDay.singleRows.find(
          (i) => i.title.toLowerCase() === title.toLowerCase() && i.time === time && i.assignee === assignee
        );
        if (dupItem) {
          return json(res, 409, { error: 'This task already exists on that date' });
        }

        const created = await store.createItem(code, {
          date, title, time, color, notes, assignee, repeat, createdAt: new Date().toISOString()
        });
        broadcast(code, { kind: 'item' });
        return json(res, 201, created);
      }

      const itemMatch = sub.match(/^\/items\/(\d+)$/);
      if (itemMatch) {
        const id = Number(itemMatch[1]);
        const existing = await store.getItem(code, id);
        if (!existing) return json(res, 404, { error: 'Not found' });

        if (req.method === 'PATCH') {
          const b = await readBody(req);
          if (existing.repeat !== 'none' && b.done !== undefined && b.occurrenceDate !== undefined) {
            const day = b.occurrenceDate;
            if (!validDate(day) || !expandRecurringItems([existing], new Set(), day, day).length) {
              return json(res, 400, { error: 'This task does not repeat on that date' });
            }
            await store.setItemCompletion(id, b.occurrenceDate, !!b.done);
            broadcast(code, { kind: 'item' });
            return json(res, 200, {
              ...existing,
              date: b.occurrenceDate,
              baseDate: existing.date,
              done: !!b.done
            });
          }

          const title = b.title !== undefined ? cleanStr(b.title, 200) : existing.title;
          const date = b.date !== undefined ? cleanStr(b.date, 10) : existing.date;
          const time = b.time !== undefined ? cleanStr(b.time, 5) : existing.time;
          const color = VALID_COLORS.has(b.color) ? b.color : existing.color;
          const notes = b.notes !== undefined ? cleanStr(b.notes, 400) : existing.notes;
          const assignee = b.assignee !== undefined ? cleanStr(b.assignee, 30) : (existing.assignee || '');
          const repeat = VALID_REPEATS.has(b.repeat) ? b.repeat : existing.repeat;
          const done = b.done !== undefined ? !!b.done : existing.done;

          if (!title) return json(res, 400, { error: 'Title required' });
          if (!validDate(date)) return json(res, 400, { error: 'Invalid date' });
          if (!validTime(time)) return json(res, 400, { error: 'Invalid time' });

          await store.updateItem(code, id, { date, title, time, color, notes, assignee, repeat, done });
          broadcast(code, { kind: 'item' });
          return json(res, 200, { id, date, title, time, color, notes, assignee, repeat, done, created_at: existing.created_at });
        }

        if (req.method === 'DELETE') {
          await store.deleteItem(code, id);
          broadcast(code, { kind: 'item' });
          return json(res, 200, { ok: true });
        }
      }

      // DATES
      if (sub === '/dates' && req.method === 'GET') {
        return json(res, 200, await store.listDates(code));
      }

      if (sub === '/dates' && req.method === 'POST') {
        const b = await readBody(req);
        const title = cleanStr(b.title, 120);
        const category = VALID_CATEGORIES.has(b.category) ? b.category : 'birthday';
        const month = Number(b.month);
        const day = Number(b.day);
        const year = b.year !== undefined && b.year !== '' && b.year !== null ? Number(b.year) : null;
        const recurring = b.recurring !== false;
        const notes = cleanStr(b.notes, 400);

        if (!title) return json(res, 400, { error: 'Title required' });
        if (!Number.isInteger(month) || month < 1 || month > 12) return json(res, 400, { error: 'Invalid month' });
        if (year !== null && (!Number.isInteger(year) || year < 1900 || year > 2150)) return json(res, 400, { error: 'Invalid year' });
        if (!validDayOfMonth(month, day, year)) return json(res, 400, { error: 'Invalid day for selected month' });

        const existingDates = await store.listDates(code);
        if (existingDates.length >= MAX_DATES_PER_SPACE) {
          return json(res, 400, { error: `Maximum of ${MAX_DATES_PER_SPACE} important dates reached` });
        }
        if (existingDates.some((d) => d.title.toLowerCase() === title.toLowerCase() && d.month === month && d.day === day)) {
          return json(res, 409, { error: 'This date is already saved' });
        }

        const created = await store.createDate(code, {
          title, category, month, day, year, recurring, notes, createdAt: new Date().toISOString()
        });
        broadcast(code, { kind: 'date' });
        return json(res, 201, created);
      }

      const dateMatch = sub.match(/^\/dates\/(\d+)$/);
      if (dateMatch) {
        const id = Number(dateMatch[1]);
        const existing = await store.getDate(code, id);
        if (!existing) return json(res, 404, { error: 'Not found' });

        if (req.method === 'PATCH') {
          const b = await readBody(req);
          const title = b.title !== undefined ? cleanStr(b.title, 120) : existing.title;
          const category = VALID_CATEGORIES.has(b.category) ? b.category : existing.category;
          const month = b.month !== undefined ? Number(b.month) : existing.month;
          const day = b.day !== undefined ? Number(b.day) : existing.day;
          const year = b.year !== undefined ? (b.year === '' || b.year === null ? null : Number(b.year)) : existing.year;
          const recurring = b.recurring !== undefined ? !!b.recurring : existing.recurring;
          const notes = b.notes !== undefined ? cleanStr(b.notes, 400) : existing.notes;

          if (!title) return json(res, 400, { error: 'Title required' });
          if (!Number.isInteger(month) || month < 1 || month > 12) return json(res, 400, { error: 'Invalid month' });
          if (year !== null && (!Number.isInteger(year) || year < 1900 || year > 2150)) return json(res, 400, { error: 'Invalid year' });
          if (!validDayOfMonth(month, day, year)) return json(res, 400, { error: 'Invalid day for selected month' });

          await store.updateDate(code, id, { title, category, month, day, year, recurring, notes });
          broadcast(code, { kind: 'date' });
          return json(res, 200, { id, title, category, month, day, year, recurring, notes, created_at: existing.created_at });
        }

        if (req.method === 'DELETE') {
          await store.deleteDate(code, id);
          broadcast(code, { kind: 'date' });
          return json(res, 200, { ok: true });
        }
      }

      // HABITS
      if (sub === '/habits' && req.method === 'GET') {
        return json(res, 200, await store.listHabits(code));
      }

      if (sub === '/habits' && req.method === 'POST') {
        const b = await readBody(req);
        const name = cleanStr(b.name, 100);
        const icon = cleanStr(b.icon || '⚡', 12) || '⚡';
        const color = validHex(b.color) ? b.color : '#10b981';
        const startDate = validIsoDate(b.startDate) ? new Date(b.startDate).toISOString() : new Date().toISOString();
        if (!name) return json(res, 400, { error: 'Please enter a streak name' });
        if (b.startDate && !validIsoDate(b.startDate)) {
          return json(res, 400, { error: 'Start date cannot be in the future' });
        }

        const existingHabits = await store.listHabits(code);
        if (existingHabits.length >= MAX_HABITS_PER_SPACE) {
          return json(res, 400, { error: `Maximum of ${MAX_HABITS_PER_SPACE} streaks per calendar reached` });
        }
        if (existingHabits.some((h) => h.name.toLowerCase() === name.toLowerCase())) {
          return json(res, 409, { error: 'This streak already exists' });
        }

        const created = await store.createHabit(code, {
          id: generateHabitId(), name, icon, color, startDate, createdAt: new Date().toISOString()
        });
        broadcast(code, { kind: 'habit' });
        return json(res, 201, created);
      }

      const habitResetMatch = sub.match(/^\/habits\/([A-Za-z0-9_-]{1,64})\/reset$/);
      if (habitResetMatch && req.method === 'POST') {
        const id = habitResetMatch[1];
        const existing = await store.getHabit(code, id);
        if (!existing) return json(res, 404, { error: 'Streak not found' });

        const history = [...(existing.resetHistory || []), { date: existing.startDate }].slice(-MAX_HISTORY_PER_ENTRY);
        const now = new Date().toISOString();
        await store.updateHabit(code, id, {
          name: existing.name, icon: existing.icon, color: existing.color, startDate: now, resetHistory: history
        });
        broadcast(code, { kind: 'habit' });
        return json(res, 200, { ...existing, startDate: now, resetHistory: history });
      }

      const habitMatch = sub.match(/^\/habits\/([A-Za-z0-9_-]{1,64})$/);
      if (habitMatch) {
        const id = habitMatch[1];
        const existing = await store.getHabit(code, id);
        if (!existing) return json(res, 404, { error: 'Streak not found' });

        if (req.method === 'PATCH') {
          const b = await readBody(req);
          const name = b.name !== undefined ? cleanStr(b.name, 100) : existing.name;
          const icon = b.icon !== undefined ? (cleanStr(b.icon, 12) || '⚡') : existing.icon;
          const color = validHex(b.color) ? b.color : existing.color;
          if (b.startDate !== undefined && !validIsoDate(b.startDate)) {
            return json(res, 400, { error: 'Start date cannot be in the future' });
          }
          const startDate = b.startDate !== undefined ? new Date(b.startDate).toISOString() : existing.startDate;
          if (!name) return json(res, 400, { error: 'Please enter a streak name' });

          await store.updateHabit(code, id, { name, icon, color, startDate, resetHistory: existing.resetHistory });
          broadcast(code, { kind: 'habit' });
          return json(res, 200, { ...existing, name, icon, color, startDate });
        }

        if (req.method === 'DELETE') {
          await store.deleteHabit(code, id);
          broadcast(code, { kind: 'habit' });
          return json(res, 200, { ok: true });
        }
      }

      // ROUTINES
      if (sub === '/routines' && req.method === 'GET') {
        const todayIso = validDate(url.searchParams.get('today'))
          ? url.searchParams.get('today')
          : toIsoDate(new Date());
        const routines = await store.listRoutines(code);
        const out = await Promise.all(
          routines.map(async (r) => {
            const logs = await store.getRoutineLogs(r.id, MAX_HISTORY_PER_ENTRY);
            const datesSet = new Set(logs);
            return { ...r, logs: logs.slice(0, 31), doneToday: datesSet.has(todayIso), streak: computeRoutineStreak(datesSet, todayIso) };
          })
        );
        return json(res, 200, out);
      }

      if (sub === '/routines' && req.method === 'POST') {
        const b = await readBody(req);
        const title = cleanStr(b.title, 80);
        const icon = cleanStr(b.icon || '💧', 12) || '💧';
        const color = validHex(b.color) ? b.color : '#1f6f54';
        if (!title) return json(res, 400, { error: 'Please enter a routine name' });

        const existingRoutines = await store.listRoutines(code);
        if (existingRoutines.length >= MAX_ROUTINES_PER_SPACE) {
          return json(res, 400, { error: `Maximum of ${MAX_ROUTINES_PER_SPACE} daily routines per calendar reached` });
        }
        if (existingRoutines.some((r) => r.title.toLowerCase() === title.toLowerCase())) {
          return json(res, 409, { error: 'This routine already exists' });
        }

        const created = await store.createRoutine(code, { title, icon, color, createdAt: new Date().toISOString() });
        broadcast(code, { kind: 'routine' });
        return json(res, 201, { ...created, logs: [], doneToday: false, streak: 0 });
      }

      const routineToggleMatch = sub.match(/^\/routines\/(\d+)\/toggle$/);
      if (routineToggleMatch && req.method === 'POST') {
        const id = Number(routineToggleMatch[1]);
        const existing = await store.getRoutine(code, id);
        if (!existing) return json(res, 404, { error: 'Routine not found' });

        const b = await readBody(req);
        const date = validDate(b.date) ? b.date : toIsoDate(new Date());
        const todayRef = validDate(b.today) ? b.today : date;
        if (date > offsetIsoDate(1)) return json(res, 400, { error: 'Cannot check in for a future date' });
        const done = await store.toggleRoutineLog(id, date);
        const logs = await store.getRoutineLogs(id, MAX_HISTORY_PER_ENTRY);
        broadcast(code, { kind: 'routine' });
        return json(res, 200, { id, date, done, streak: computeRoutineStreak(new Set(logs), todayRef) });
      }

      const routineMatch = sub.match(/^\/routines\/(\d+)$/);
      if (routineMatch) {
        const id = Number(routineMatch[1]);
        const existing = await store.getRoutine(code, id);
        if (!existing) return json(res, 404, { error: 'Routine not found' });

        if (req.method === 'PATCH') {
          const b = await readBody(req);
          const title = b.title !== undefined ? cleanStr(b.title, 80) : existing.title;
          const icon = b.icon !== undefined ? (cleanStr(b.icon, 12) || '💧') : existing.icon;
          const color = validHex(b.color) ? b.color : existing.color;
          if (!title) return json(res, 400, { error: 'Please enter a routine name' });
          await store.updateRoutine(code, id, { title, icon, color });
          broadcast(code, { kind: 'routine' });
          return json(res, 200, { ...existing, title, icon, color });
        }

        if (req.method === 'DELETE') {
          await store.deleteRoutine(code, id);
          broadcast(code, { kind: 'routine' });
          return json(res, 200, { ok: true });
        }
      }

      // SUMMARY
      if (sub === '/summary' && req.method === 'GET') {

        const now = new Date();
        const yearParam = Number(url.searchParams.get('year'));
        const year = Number.isInteger(yearParam) && yearParam >= 1970 && yearParam <= 2150 ? yearParam : now.getFullYear();
        const todayIso = validDate(url.searchParams.get('today')) ? url.searchParams.get('today') : toIsoDate(now);

        const yearStart = `${year}-01-01`;
        const yearEnd = `${year}-12-31`;
        const { singleRows, recurringRows, completedSet } = await store.getItemsForRange(code, yearStart, yearEnd);

        let expandedRecurring = [];
        if (todayIso >= yearStart) {
          const recEnd = todayIso < yearEnd ? todayIso : yearEnd;
          expandedRecurring = expandRecurringItems(recurringRows, completedSet, yearStart, recEnd);
        }
        const allYearItems = [...singleRows, ...expandedRecurring];

        const routines = await store.listRoutines(code);
        const routineLogs = await store.getRoutineLogsInRange(routines.map((r) => r.id), yearStart, yearEnd);
        const allDates = (await store.listDates(code)).filter((d) => d.recurring || d.year === year);

        const months = Array.from({ length: 12 }, (_, idx) => ({
          month: idx + 1,
          tasksDone: 0,
          tasksTotal: 0,
          tasksPlanned: 0,
          routineCheckins: 0,
          activeDays: 0,
          datesCount: 0
        }));

        const dayActivity = {};
        const ensureDay = (iso) => {
          if (!dayActivity[iso]) dayActivity[iso] = { tasksDone: 0, tasksTotal: 0, routinesDone: 0 };
          return dayActivity[iso];
        };

        for (const item of allYearItems) {
          const mIdx = Number(item.date.slice(5, 7)) - 1;
          if (mIdx < 0 || mIdx > 11) continue;
          const isFutureSingle = item.repeat === 'none' && item.date > todayIso && !item.done;
          if (isFutureSingle) {
            months[mIdx].tasksPlanned++;
          } else {
            months[mIdx].tasksTotal++;
            const da = ensureDay(item.date);
            da.tasksTotal++;
            if (item.done) {
              months[mIdx].tasksDone++;
              da.tasksDone++;
            }
          }
        }

        const routineByMonthMap = new Map();
        for (const r of routines) routineByMonthMap.set(r.id, Array(12).fill(0));
        for (const log of routineLogs) {
          const mIdx = Number(log.date.slice(5, 7)) - 1;
          if (mIdx >= 0 && mIdx <= 11) {
            months[mIdx].routineCheckins++;
            const arr = routineByMonthMap.get(log.routine_id);
            if (arr) arr[mIdx]++;
            ensureDay(log.date).routinesDone++;
          }
        }

        for (const [iso, act] of Object.entries(dayActivity)) {
          if (act.tasksDone > 0 || act.routinesDone > 0) {
            const mIdx = Number(iso.slice(5, 7)) - 1;
            if (mIdx >= 0 && mIdx <= 11) months[mIdx].activeDays++;
          }
        }

        for (const d of allDates) {
          if (d.month >= 1 && d.month <= 12) months[d.month - 1].datesCount++;
        }

        const routinesSummary = await Promise.all(
          routines.map(async (r) => {
            const logsForStreak = await store.getRoutineLogs(r.id, MAX_HISTORY_PER_ENTRY);
            const byMonth = routineByMonthMap.get(r.id) || Array(12).fill(0);
            return {
              id: r.id,
              title: r.title,
              icon: r.icon,
              color: r.color,
              byMonth,
              yearTotal: byMonth.reduce((a, b) => a + b, 0),
              streak: computeRoutineStreak(new Set(logsForStreak), todayIso)
            };
          })
        );

        const totals = months.reduce(
          (acc, m) => {
            acc.tasksDone += m.tasksDone;
            acc.tasksTotal += m.tasksTotal;
            acc.tasksPlanned += m.tasksPlanned;
            acc.routineCheckins += m.routineCheckins;
            acc.activeDays += m.activeDays;
            acc.datesCount += m.datesCount;
            return acc;
          },
          { tasksDone: 0, tasksTotal: 0, tasksPlanned: 0, routineCheckins: 0, activeDays: 0, datesCount: 0 }
        );

        return json(res, 200, { year, totals, months, routines: routinesSummary, dayActivity });
      }

      // EXPORT
      if (sub === '/export' && req.method === 'GET') {
        const [itemsRaw, completions, dates, habits, routinesRaw] = await Promise.all([
          store.getAllItems(code),
          store.listCompletions(code),
          store.listDates(code),
          store.listHabits(code),
          store.listRoutines(code)
        ]);
        const routines = await Promise.all(
          routinesRaw.map(async (r) => ({ ...r, logs: await store.getRoutineLogs(r.id, MAX_HISTORY_PER_ENTRY) }))
        );
        const completedByItem = new Map();
        for (const c of completions) {
          if (!completedByItem.has(c.item_id)) completedByItem.set(c.item_id, []);
          completedByItem.get(c.item_id).push(c.date);
        }
        const items = itemsRaw.map((i) =>
          i.repeat === 'none' ? i : { ...i, completedDates: completedByItem.get(i.id) || [] }
        );

        const payload = JSON.stringify({
          exportedAt: new Date().toISOString(),
          space: { id: space.id, name: space.name, type: space.type, members: space.members },
          items,
          dates,
          habits,
          routines
        }, null, 2);

        const fname = `DaySchedule_${code}_${toIsoDate(new Date())}.json`;
        res.writeHead(200, headersFor(req, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${fname}"`,
          'Cache-Control': 'no-store'
        }));
        return res.end(payload);
      }
    }

    // Static files from /public (strictly jailed to PUBLIC_DIR)
    if (req.method === 'GET' || req.method === 'HEAD') {
      const filePath = path.resolve(PUBLIC_DIR, '.' + (p === '/' ? '/index.html' : p));
      const type = MIME[path.extname(filePath)];
      const stat = type && filePath.startsWith(PUBLIC_DIR + path.sep)
        ? await fs.promises.stat(filePath).catch(() => null)
        : null;
      if (stat && stat.isFile()) {
        const etag = `"${stat.size.toString(36)}-${Math.floor(stat.mtimeMs).toString(36)}"`;
        const headers = headersFor(req, { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: etag });
        if (req.headers['if-none-match'] === etag) {
          res.writeHead(304, headers);
          return res.end();
        }
        const content = await fs.promises.readFile(filePath);
        res.writeHead(200, { ...headers, 'Content-Length': content.length });
        return res.end(req.method === 'HEAD' ? undefined : content);
      }
    }

    json(res, 404, { error: 'Not found' });
  } catch (err) {
    if (res.headersSent) {
      console.error('[Server Error]', err);
      return res.destroy();
    }
    const status = err && Number.isInteger(err.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) {
      console.error('[Server Error]', err);
      return json(res, 500, { error: 'Server error' });
    }
    // Do not keep reading an oversized upload
    if (status === 413) res.on('finish', () => req.destroy());
    json(res, status, { error: err.message || 'Bad request' }, status === 413 ? { Connection: 'close' } : {});
  }
});

// Drop clients that send headers or bodies too slowly (live streams are not affected)
server.headersTimeout = 15_000;
server.requestTimeout = 60_000;

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use.`);
    process.exit(1);
  }
  console.error(err);
});

const shutdown = () => {
  closeStreams(() => true);
  server.close(async () => {
    if (store) await store.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 1500).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

(async () => {
  try {
    store = await createStore({ mongoUri: MONGO_URI, dbPath: DB_PATH });
    server.listen(PORT, HOST, () => {
      console.log(`DaySchedule: http://localhost:${PORT} [DB: ${store.kind}]`);
    });
  } catch (err) {
    console.error('Database connection error:', err.message);
    process.exit(1);
  }
})();
