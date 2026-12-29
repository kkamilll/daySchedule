const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { startApp } = require('./helpers');

describe('Requests and accounts', () => {
  let app;
  let req;
  before(async () => {
    app = await startApp();
    req = app.req;
  });
  after(() => app?.stop());

  it('exposes health endpoint and blocks unauthenticated & cross-origin requests', async () => {
    const health = await req('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);
    assert.equal(health.data.db, app.dbKind);

    const unauth = await req('/api/spaces');
    assert.equal(unauth.status, 401);

    const csrf = await req('/api/auth/login', {
      method: 'POST',
      origin: 'https://evil.example',
      body: { email: 'a@b.com', password: 'Password123!' }
    });
    assert.equal(csrf.status, 403);
  });

  it('survives malformed URLs and rejects non-JSON bodies', async () => {
    const reply = await new Promise((resolve, reject) => {
      const socket = net.connect(app.port, '127.0.0.1', () => socket.write('GET // HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'));
      let data = '';
      socket.on('data', (chunk) => { data += chunk; });
      socket.on('end', () => resolve(data));
      socket.on('error', reject);
    });
    assert.match(reply, /^HTTP\/1\.1 400/);
    assert.equal((await req('/api/health')).status, 200);

    const form = await fetch(`${app.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: '{"email":"a@b.com","password":"x"}'
    });
    assert.equal(form.status, 415);

    const big = await req('/api/auth/login', { method: 'POST', body: { email: 'x'.repeat(10000) } });
    assert.equal(big.status, 413);
  });

  it('answers 4xx when a field holds an object instead of text', async () => {
    const trap = { toString: 1, valueOf: 1 };
    const login = await req('/api/auth/login', { method: 'POST', body: { email: trap, password: trap } });
    assert.equal(login.status, 401);
    const user = await app.newUser('Tina');
    for (const [path, body] of [
      ['/items', { title: trap, date: '2026-01-01' }],
      ['/items', { title: 'Task', date: trap }],
      ['/dates', { title: 'Date', month: trap, day: 1 }],
      ['/dates', { title: 'Date', month: 1, day: 1, year: trap }],
      ['/habits', { name: 'Streak', startDate: trap }]
    ]) {
      assert.equal((await user.call(user.base + path, 'POST', body)).status, 400, JSON.stringify(body));
    }
  });

  it('serves only files from public/', async () => {
    const page = await fetch(app.baseUrl);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
    for (const target of ['/../server.js', '/..%2fserver.js', '/%2e%2e/package.json', '/.env']) {
      assert.equal((await fetch(app.baseUrl + target)).status, 404);
    }
  });

  it('changes the password and signs out other sessions', async () => {
    const user = await app.newUser('Alice');
    const { email, password } = user;
    const other = await req('/api/auth/login', { method: 'POST', body: { email, password } });
    assert.equal(other.status, 200);

    const change = (currentPassword) =>
      user.call('/api/auth/password', 'POST', { currentPassword, newPassword: 'NewPassword456!' });
    assert.equal((await change('wrong-password')).status, 401);
    assert.equal((await change(password)).status, 200);

    assert.equal((await user.call('/api/auth/me')).data.authenticated, true);
    assert.equal((await req('/api/auth/me', { cookie: other.cookie })).data.authenticated, false);
  });

  it('signs out: the old cookie stops working', async () => {
    const user = await app.newUser('Leo');
    assert.equal((await user.call('/api/auth/logout', 'POST')).status, 200);
    assert.equal((await user.call('/api/spaces')).status, 401);
  });

  it('rejects weak or duplicate registrations', async () => {
    const register = (body) => req('/api/auth/register', { method: 'POST', body });
    assert.equal((await register({ name: 'X', email: 'x@example.com', password: 'short' })).status, 400);
    assert.equal((await register({ name: 'X', email: 'not-an-email', password: 'Password123!' })).status, 400);
    await app.newUser('Nina');
    assert.equal((await register({ name: 'X', email: 'NINA@example.com', password: 'Password123!' })).status, 409);
  });

  it('reset-password sets a new password and ends all sessions', async () => {
    const user = await app.newUser('Omar');
    const { stdout } = await app.runScript('scripts/reset-password.js', user.email);
    const password = stdout.match(/New password for \S+: (\S+)/)[1];
    assert.equal((await user.call('/api/spaces')).status, 401);
    const login = await req('/api/auth/login', { method: 'POST', body: { email: user.email, password } });
    assert.equal(login.status, 200);
  });

  it('deletes an account only with the right password, together with its calendars', async () => {
    const user = await app.newUser('Paul');
    const guest = await app.newUser('Rita');
    await guest.call('/api/spaces/join', 'POST', { code: user.space.inviteCode });

    assert.equal((await user.call('/api/auth/account', 'DELETE', { password: 'wrong-password' })).status, 401);
    assert.equal((await user.call('/api/auth/account', 'DELETE', { password: user.password })).status, 200);
    assert.equal((await user.call('/api/spaces')).status, 401);
    assert.equal((await guest.call(user.base)).status, 404);
    const login = await req('/api/auth/login', { method: 'POST', body: { email: user.email, password: user.password } });
    assert.equal(login.status, 401);
  });

  it('ignores a spoofed X-Forwarded-For when limiting login attempts', async () => {
    let last;
    for (let i = 0; i < 14; i++) {
      last = await fetch(`${app.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.0.0.${i}` },
        body: JSON.stringify({ email: 'nobody@example.com', password: 'Password123!' })
      });
    }
    assert.equal(last.status, 429);
  });
});

describe('DISABLE_REGISTRATION', () => {
  it('blocks new accounts', async () => {
    const app = await startApp({ DISABLE_REGISTRATION: 'true' });
    try {
      assert.equal((await app.req('/api/auth/me')).data.registrationDisabled, true);
      const body = { name: 'Stranger', email: 'stranger@example.com', password: 'Password123!' };
      assert.equal((await app.req('/api/auth/register', { method: 'POST', body })).status, 403);
    } finally {
      await app.stop();
    }
  });
});
