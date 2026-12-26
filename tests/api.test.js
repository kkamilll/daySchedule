const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');

const SERVER_PATH = path.resolve(__dirname, '..', 'server.js');

function startTestServer({ port, dbPath, extraEnv = {} }) {
  const child = spawn(process.execPath, [SERVER_PATH], {
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      DB_PATH: dbPath,
      MONGO_URI: '',
      DISABLE_REGISTRATION: 'false',
      ...extraEnv
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('Server failed to start within 5s'));
    }, 5000);

    child.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('DaySchedule')) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited prematurely with code ${code}`));
    });
  });
}

function makeClient(baseUrl) {
  return async function req(urlPath, { method = 'GET', body, cookie, origin = baseUrl } = {}) {
    const headers = {};
    if (origin !== null) headers.Origin = origin;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;

    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const setCookie = res.headers.get('set-cookie');
    const nextCookie = setCookie ? setCookie.split(';')[0] : cookie;
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data, cookie: nextCookie };
  };
}

function cleanupDb(dbPath) {
  for (const suffix of ['', '-shm', '-wal']) {
    try { fs.unlinkSync(dbPath + suffix); } catch {}
  }
}

describe('DaySchedule API & Security Suite', () => {
  const port = 3491;
  const baseUrl = `http://127.0.0.1:${port}`;
  const dbPath = path.join(os.tmpdir(), `dayschedule_test_${process.pid}.db`);
  const req = makeClient(baseUrl);

  let srv;
  let aliceCookie;
  let aliceSpaceId;
  let aliceInvite;
  let bobCookie;

  before(async () => {
    cleanupDb(dbPath);
    srv = await startTestServer({ port, dbPath });
  });

  after(async () => {
    if (srv) srv.kill();
    await new Promise((r) => setTimeout(r, 250));
    cleanupDb(dbPath);
  });

  it('exposes health endpoint and blocks unauthenticated & cross-origin requests', async () => {
    const health = await req('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);
    assert.equal(health.data.db, 'sqlite');

    const unauth = await req('/api/spaces');
    assert.equal(unauth.status, 401);

    const csrf = await req('/api/auth/login', {
      method: 'POST',
      origin: 'https://evil.example',
      body: { email: 'a@b.com', password: 'Password123!' }
    });
    assert.equal(csrf.status, 403);
  });

  it('registers users, auto-seeds demo data, and changes password while revoking other sessions', async () => {
    const reg = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'Alice', email: 'alice@example.com', password: 'OldPassword123!' }
    });
    assert.equal(reg.status, 201);
    aliceCookie = reg.cookie;

    // Second login session for Alice
    const login2 = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'alice@example.com', password: 'OldPassword123!' }
    });
    assert.equal(login2.status, 200);

    // Wrong current password rejected
    const badPw = await req('/api/auth/password', {
      method: 'POST',
      cookie: aliceCookie,
      body: { currentPassword: 'WrongPassword!', newPassword: 'NewPassword456!' }
    });
    assert.equal(badPw.status, 401);

    // Valid password change revokes second session
    const okPw = await req('/api/auth/password', {
      method: 'POST',
      cookie: aliceCookie,
      body: { currentPassword: 'OldPassword123!', newPassword: 'NewPassword456!' }
    });
    assert.equal(okPw.status, 200);

    const sess1 = await req('/api/auth/me', { cookie: aliceCookie });
    const sess2 = await req('/api/auth/me', { cookie: login2.cookie });
    assert.equal(sess1.data.authenticated, true);
    assert.equal(sess2.data.authenticated, false);

    // Verify auto-seeded sample data
    const spaces = await req('/api/spaces', { cookie: aliceCookie });
    assert.equal(spaces.status, 200);
    assert.equal(spaces.data.length, 1);
    aliceSpaceId = spaces.data[0].id;
    aliceInvite = spaces.data[0].inviteCode;

    const meta = await req(`/api/spaces/${aliceSpaceId}`, { cookie: aliceCookie });
    assert.equal(meta.data.hasDemoData, true);
  });

  it('enforces strict per-calendar RBAC and invite code rotation', async () => {
    const regBob = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'Bob', email: 'bob@example.com', password: 'BobPassword123!' }
    });
    assert.equal(regBob.status, 201);
    bobCookie = regBob.cookie;

    // Bob cannot access Alice's private calendar
    const readDenied = await req(`/api/spaces/${aliceSpaceId}/items`, { cookie: bobCookie });
    assert.equal(readDenied.status, 404);

    // Bob joins with invite code
    const joined = await req('/api/spaces/join', {
      method: 'POST',
      cookie: bobCookie,
      body: { code: aliceInvite }
    });
    assert.equal(joined.status, 200);

    // Non-owner cannot edit calendar settings or delete it
    const patchDenied = await req(`/api/spaces/${aliceSpaceId}`, {
      method: 'PATCH',
      cookie: bobCookie,
      body: { name: 'Hacked' }
    });
    assert.equal(patchDenied.status, 403);

    const delDenied = await req(`/api/spaces/${aliceSpaceId}`, {
      method: 'DELETE',
      cookie: bobCookie
    });
    assert.equal(delDenied.status, 403);

    // Rotate invite code invalidates old code
    const rot = await req(`/api/spaces/${aliceSpaceId}/rotate-invite`, {
      method: 'POST',
      cookie: aliceCookie
    });
    assert.equal(rot.status, 200);
    assert.notEqual(rot.data.inviteCode, aliceInvite);

    const oldCodeJoin = await req('/api/spaces/join', {
      method: 'POST',
      cookie: bobCookie,
      body: { code: aliceInvite }
    });
    assert.equal(oldCodeJoin.status, 404);
  });

  it('validates dates, prevents duplicates, and handles demo clear + JSON backup import', async () => {
    // Reject impossible dates and future habit starts
    const badTask = await req(`/api/spaces/${aliceSpaceId}/items`, {
      method: 'POST',
      cookie: aliceCookie,
      body: { title: 'Bad date', date: '2026-02-31' }
    });
    assert.equal(badTask.status, 400);

    const badDate = await req(`/api/spaces/${aliceSpaceId}/dates`, {
      method: 'POST',
      cookie: aliceCookie,
      body: { title: 'Feb 30', category: 'birthday', month: 2, day: 30, year: 2026 }
    });
    assert.equal(badDate.status, 400);

    const futureHabit = await req(`/api/spaces/${aliceSpaceId}/habits`, {
      method: 'POST',
      cookie: aliceCookie,
      body: { name: 'Future', startDate: new Date(Date.now() + 86400000 * 3).toISOString() }
    });
    assert.equal(futureHabit.status, 400);

    // Add custom task + duplicate check
    const t1 = await req(`/api/spaces/${aliceSpaceId}/items`, {
      method: 'POST',
      cookie: aliceCookie,
      body: { title: 'Custom User Task', date: '2026-12-24', time: '14:00' }
    });
    assert.equal(t1.status, 201);

    const tDup = await req(`/api/spaces/${aliceSpaceId}/items`, {
      method: 'POST',
      cookie: aliceCookie,
      body: { title: 'Custom User Task', date: '2026-12-24', time: '14:00' }
    });
    assert.equal(tDup.status, 409);

    // Export full backup before clearing demo
    const exported = await req(`/api/spaces/${aliceSpaceId}/export`, { cookie: aliceCookie });
    assert.equal(exported.status, 200);
    assert.ok(exported.data.items.length >= 8);

    // Delete demo data preserves custom task
    const cleared = await req(`/api/spaces/${aliceSpaceId}/demo`, {
      method: 'DELETE',
      cookie: aliceCookie
    });
    assert.equal(cleared.status, 200);

    const remainingItems = await req(`/api/spaces/${aliceSpaceId}/items`, { cookie: aliceCookie });
    assert.equal(remainingItems.data.length, 1);
    assert.equal(remainingItems.data[0].title, 'Custom User Task');

    // Cannot delete only remaining calendar
    const delLast = await req(`/api/spaces/${aliceSpaceId}`, { method: 'DELETE', cookie: aliceCookie });
    assert.equal(delLast.status, 400);

    // Create second calendar, import backup twice (deduplicated), then delete it
    const sp2 = await req('/api/spaces', {
      method: 'POST',
      cookie: aliceCookie,
      body: { name: 'Work Plan', type: 'team' }
    });
    assert.equal(sp2.status, 201);

    const imp1 = await req(`/api/spaces/${sp2.data.id}/import`, {
      method: 'POST',
      cookie: aliceCookie,
      body: exported.data
    });
    assert.equal(imp1.status, 200);
    assert.ok(imp1.data.imported.items >= 8);

    const imp2 = await req(`/api/spaces/${sp2.data.id}/import`, {
      method: 'POST',
      cookie: aliceCookie,
      body: exported.data
    });
    assert.equal(imp2.data.imported.items, 0);

    const delSp2 = await req(`/api/spaces/${sp2.data.id}`, { method: 'DELETE', cookie: aliceCookie });
    assert.equal(delSp2.status, 200);
  });

  it('survives malformed URLs and rejects non-JSON bodies', async () => {
    const reply = await new Promise((resolve, reject) => {
      const socket = net.connect(port, '127.0.0.1', () => socket.write('GET // HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'));
      let data = '';
      socket.on('data', (chunk) => { data += chunk; });
      socket.on('end', () => resolve(data));
      socket.on('error', reject);
    });
    assert.match(reply, /^HTTP\/1\.1 400/);
    assert.equal((await req('/api/health')).status, 200);

    const form = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: '{"email":"a@b.com","password":"x"}'
    });
    assert.equal(form.status, 415);

    const big = await req('/api/auth/login', { method: 'POST', body: { email: 'x'.repeat(10000) } });
    assert.equal(big.status, 413);
  });

  it('serves only files from public/', async () => {
    const page = await fetch(baseUrl);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
    for (const target of ['/../server.js', '/..%2fserver.js', '/%2e%2e/package.json', '/.env']) {
      assert.equal((await fetch(baseUrl + target)).status, 404);
    }
  });

  it('cuts off a removed member: live stream closes and the old invite code dies', async () => {
    const space = `/api/spaces/${aliceSpaceId}`;
    const { data: before } = await req(space, { cookie: aliceCookie });
    const bob = before.joinedUsers.find((u) => u.name === 'Bob');

    const stream = await fetch(`${baseUrl}${space}/stream`, { headers: { Cookie: bobCookie } });
    assert.equal(stream.status, 200);
    const ended = stream.text();

    const kicked = await req(`${space}/users/${bob.id}`, { method: 'DELETE', cookie: aliceCookie });
    assert.equal(kicked.status, 200);
    await ended; // resolves only once the server has closed the stream

    assert.equal((await req(`${space}/items`, { cookie: bobCookie })).status, 404);
    const rejoin = await req('/api/spaces/join', { method: 'POST', cookie: bobCookie, body: { code: before.inviteCode } });
    assert.equal(rejoin.status, 404);
  });

  it('limits ranges and accepts completions only on days a task repeats', async () => {
    const items = `/api/spaces/${aliceSpaceId}/items`;
    assert.equal((await req(`${items}?from=1970-01-01&to=2150-12-31`, { cookie: aliceCookie })).status, 400);

    const rent = await req(items, {
      method: 'POST',
      cookie: aliceCookie,
      body: { title: 'Rent', date: '2026-01-31', repeat: 'monthly' }
    });
    const feb = await req(`${items}?from=2026-02-01&to=2026-02-28`, { cookie: aliceCookie });
    assert.deepEqual(feb.data.filter((i) => i.title === 'Rent').map((i) => i.date), ['2026-02-28']);

    const complete = (occurrenceDate) =>
      req(`${items}/${rent.data.id}`, { method: 'PATCH', cookie: aliceCookie, body: { done: true, occurrenceDate } });
    assert.equal((await complete('2026-02-10')).status, 400);
    assert.equal((await complete('2026-02-28')).status, 200);
  });

  it('keeps full history through export and import', async () => {
    const base = `/api/spaces/${aliceSpaceId}`;
    const routine = await req(`${base}/routines`, { method: 'POST', cookie: aliceCookie, body: { title: 'Stretch' } });
    await req(`${base}/routines/${routine.data.id}/toggle`, { method: 'POST', cookie: aliceCookie, body: { date: '2026-01-05' } });
    const habit = await req(`${base}/habits`, { method: 'POST', cookie: aliceCookie, body: { name: 'No sugar' } });
    await req(`${base}/habits/${habit.data.id}/reset`, { method: 'POST', cookie: aliceCookie });

    const backup = await req(`${base}/export`, { cookie: aliceCookie });
    const copy = await req('/api/spaces', { method: 'POST', cookie: aliceCookie, body: { name: 'Copy' } });
    await req(`/api/spaces/${copy.data.id}/import`, { method: 'POST', cookie: aliceCookie, body: backup.data });
    const restored = await req(`/api/spaces/${copy.data.id}/export`, { cookie: aliceCookie });

    assert.deepEqual(restored.data.items.find((i) => i.title === 'Rent').completedDates, ['2026-02-28']);
    assert.deepEqual(restored.data.routines.find((r) => r.title === 'Stretch').logs, ['2026-01-05']);
    assert.equal(restored.data.habits.find((h) => h.name === 'No sugar').resetHistory.length, 1);
  });

  it('removing sample data keeps the user\'s own entries with the same name', async () => {
    const base = `/api/spaces/${aliceSpaceId}`;
    await req(`${base}/items`, { method: 'POST', cookie: aliceCookie, body: { title: 'Read 20 pages', date: '2026-03-01' } });
    await req(`${base}/demo`, { method: 'POST', cookie: aliceCookie });
    await req(`${base}/demo`, { method: 'DELETE', cookie: aliceCookie });
    const items = await req(`${base}/items`, { cookie: aliceCookie });
    assert.ok(items.data.some((i) => i.title === 'Read 20 pages'));
    assert.equal((await req(base, { cookie: aliceCookie })).data.hasDemoData, false);
  });

  it('deletes an account only with the right password, together with its calendars', async () => {
    const remove = (password) =>
      req('/api/auth/account', { method: 'DELETE', cookie: aliceCookie, body: { password } });
    assert.equal((await remove('wrong-password')).status, 401);
    assert.equal((await remove('NewPassword456!')).status, 200);
    assert.equal((await req('/api/spaces', { cookie: aliceCookie })).status, 401);
    const login = await req('/api/auth/login', { method: 'POST', body: { email: 'alice@example.com', password: 'NewPassword456!' } });
    assert.equal(login.status, 401);
  });

  it('ignores a spoofed X-Forwarded-For when limiting login attempts', async () => {
    let last;
    for (let i = 0; i < 14; i++) {
      last = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.0.0.${i}` },
        body: JSON.stringify({ email: 'nobody@example.com', password: 'Password123!' })
      });
    }
    assert.equal(last.status, 429);
  });

  it('enforces DISABLE_REGISTRATION=true when configured', async () => {
    const lockedPort = 3492;
    const lockedDb = path.join(os.tmpdir(), `dayschedule_locked_${process.pid}.db`);
    cleanupDb(lockedDb);
    const lockedSrv = await startTestServer({
      port: lockedPort,
      dbPath: lockedDb,
      extraEnv: { DISABLE_REGISTRATION: 'true' }
    });
    try {
      const lockedReq = makeClient(`http://127.0.0.1:${lockedPort}`);
      const me = await lockedReq('/api/auth/me');
      assert.equal(me.data.registrationDisabled, true);

      const blocked = await lockedReq('/api/auth/register', {
        method: 'POST',
        body: { name: 'Stranger', email: 'stranger@example.com', password: 'Password123!' }
      });
      assert.equal(blocked.status, 403);
    } finally {
      lockedSrv.kill();
      await new Promise((r) => setTimeout(r, 200));
      cleanupDb(lockedDb);
    }
  });
});
