const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp } = require('./helpers');

describe('Shared calendars', () => {
  let app;
  let alice;
  let bob;
  before(async () => {
    app = await startApp();
    alice = await app.newUser('Alice');
    bob = await app.newUser('Bob');
  });
  after(() => app?.stop());

  const inviteCode = async () => (await alice.call(alice.base)).data.inviteCode;

  it('hides a calendar from people who have not joined', async () => {
    for (const path of ['', '/items', '/dates', '/habits', '/routines', '/summary', '/export', '/stream']) {
      assert.equal((await bob.call(alice.base + path)).status, 404, path || '/');
    }
  });

  it('lets a member plan, but not manage the calendar', async () => {
    const joined = await bob.call('/api/spaces/join', 'POST', { code: await inviteCode() });
    assert.equal(joined.status, 200);
    assert.equal(joined.data.inviteCode, null);

    assert.equal((await bob.call(`${alice.base}/items`, 'POST', { title: 'From Bob', date: '2026-05-01' })).status, 201);
    assert.equal((await bob.call(alice.base, 'PATCH', { name: 'Hacked' })).status, 403);
    assert.equal((await bob.call(alice.base, 'DELETE')).status, 403);
    assert.equal((await bob.call(`${alice.base}/import`, 'POST', {})).status, 403);
    assert.equal((await bob.call(`${alice.base}/rotate-invite`, 'POST')).status, 403);
  });

  it('rotating the invite code disables the old one', async () => {
    const old = await inviteCode();
    const rotated = await alice.call(`${alice.base}/rotate-invite`, 'POST');
    assert.notEqual(rotated.data.inviteCode, old);
    assert.equal((await bob.call('/api/spaces/join', 'POST', { code: old })).status, 404);
  });

  it('pushes changes to connected members', async () => {
    const stream = await fetch(`${app.baseUrl}${alice.base}/stream`, { headers: { Cookie: bob.cookie } });
    const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
    assert.match((await reader.read()).value, /event: connected/);
    await alice.call(`${alice.base}/items`, 'POST', { title: 'Ping', date: '2026-05-02' });
    assert.match((await reader.read()).value, /event: update/);
    await reader.cancel();
  });

  it('limits live connections per person, so one member cannot block the others', async () => {
    const open = async (cookie) => {
      const abort = new AbortController();
      const res = await fetch(`${app.baseUrl}${alice.base}/stream`, { headers: { Cookie: cookie }, signal: abort.signal });
      return { status: res.status, close: () => abort.abort() };
    };
    const streams = [];
    for (let i = 0; i < 11; i++) streams.push(await open(bob.cookie));
    streams.push(await open(alice.cookie));
    assert.deepEqual(streams.map((s) => s.status), [...Array(10).fill(200), 429, 200]);
    streams.forEach((s) => s.close());
  });

  it('cuts off a removed member: the live stream closes and the old code dies', async () => {
    const { data: before } = await alice.call(alice.base);
    const member = before.joinedUsers.find((u) => u.name === 'Bob');
    const stream = await fetch(`${app.baseUrl}${alice.base}/stream`, { headers: { Cookie: bob.cookie } });
    assert.equal(stream.status, 200);
    const ended = stream.text();

    assert.equal((await alice.call(`${alice.base}/users/${member.id}`, 'DELETE')).status, 200);
    await ended; // resolves only once the server has closed the stream
    assert.equal((await bob.call(`${alice.base}/items`)).status, 404);
    assert.equal((await bob.call('/api/spaces/join', 'POST', { code: before.inviteCode })).status, 404);
  });

  it('a member can leave, the owner cannot', async () => {
    await bob.call('/api/spaces/join', 'POST', { code: await inviteCode() });
    assert.equal((await alice.call(`${alice.base}/leave`, 'POST')).status, 400);
    assert.equal((await bob.call(`${alice.base}/leave`, 'POST')).status, 200);
    assert.equal((await bob.call(alice.base)).status, 404);
  });

  it('keeps the last calendar, deletes any other', async () => {
    assert.equal((await alice.call(alice.base, 'DELETE')).status, 400);
    const extra = await alice.call('/api/spaces', 'POST', { name: 'Work', type: 'team', members: 'Ann, Ben, ann' });
    assert.deepEqual(extra.data.members, ['Ann', 'Ben']);
    assert.equal((await alice.call(`/api/spaces/${extra.data.id}`, 'DELETE')).status, 200);
  });
});
