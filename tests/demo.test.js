const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

describe('Static demo', () => {
  let dir;
  let call;
  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dayschedule-demo-'));
    execFileSync(process.execPath, ['scripts/build-demo.js', dir], { cwd: ROOT });
    const window = {};
    const globals = { window, location: { origin: 'https://demo.example' }, URL, Response, Event, EventTarget, crypto, setTimeout };
    vm.runInNewContext(fs.readFileSync(path.join(dir, 'demo.js'), 'utf8'), globals);
    call = async (url, method = 'GET', body = undefined) => {
      const res = await window.fetch(url, { method, body: body && JSON.stringify(body) });
      return { status: res.status, data: await res.json() };
    };
  });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('works in a subfolder and loads the demo API before the app', () => {
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.doesNotMatch(html, /(href|src)="\//);
    assert.ok(html.indexOf('src="demo.js"') > 0 && html.indexOf('src="demo.js"') < html.indexOf('src="app.js"'));
    assert.match(html, /connect-src 'none'/);
    for (const [, file] of html.matchAll(/(?:href|src)="([^":]+)"/g)) assert.ok(fs.existsSync(path.join(dir, file)), file);
  });

  it('starts signed in, with a personal and a shared calendar', async () => {
    assert.equal((await call('/api/auth/me')).data.authenticated, true);
    assert.equal((await call('/api/auth/login', 'POST', {})).status, 403);
    const { data: spaces } = await call('/api/spaces');
    assert.deepEqual(spaces.map((s) => [s.name, s.joinedUsers.length]), [['My Calendar', 1], ['Family', 2]]);
    assert.equal((await call(`/api/spaces/${spaces[0].id}`)).data.hasDemoData, true);
    assert.equal((await call('/api/spaces/sp_unknown/items')).status, 404);
  });

  it('adds, edits, completes and deletes entries like the server', async () => {
    const { data: space } = await call('/api/spaces', 'POST', { name: 'Trip' });
    const base = `/api/spaces/${space.id}`;
    assert.equal((await call(`${base}/items`, 'POST', { title: 'Bad', date: '2026-02-31' })).status, 400);

    const { data: task } = await call(`${base}/items`, 'POST', { title: 'Pack', date: '2026-02-01', repeat: 'daily' });
    assert.equal((await call(`${base}/items`, 'POST', { title: 'Pack', date: '2026-02-01', repeat: 'daily' })).status, 409);
    await call(`${base}/items/${task.id}`, 'PATCH', { done: true, occurrenceDate: '2026-02-02' });
    const { data: days } = await call(`${base}/items?from=2026-02-01&to=2026-02-03`);
    assert.deepEqual(days.map((i) => i.done), [false, true, false]);

    const { data: routine } = await call(`${base}/routines`, 'POST', { title: 'Stretch' });
    await call(`${base}/routines/${routine.id}/toggle`, 'POST', { date: '2026-02-01' });
    const { data: habit } = await call(`${base}/habits`, 'POST', { name: 'No sugar' });
    assert.equal((await call(`${base}/habits/${habit.id}/reset`, 'POST')).data.resetHistory.length, 1);
    const { data: date } = await call(`${base}/dates`, 'POST', { title: 'Departure', month: 2, day: 3 });
    assert.equal((await call(`${base}/dates/${date.id}`, 'PATCH', { day: 4 })).data.day, 4);
    const { data: summary } = await call(`${base}/summary?year=2026&today=2026-02-03`);
    assert.deepEqual([summary.totals.tasksDone, summary.totals.routineCheckins], [1, 1]);

    const { data: backup } = await call(`${base}/export`);
    const { data: copy } = await call('/api/spaces', 'POST', { name: 'Copy' });
    const restored = await call(`/api/spaces/${copy.id}/import`, 'POST', backup);
    assert.deepEqual(restored.data.imported, { items: 1, dates: 1, habits: 1, routines: 1 });

    assert.equal((await call(`${base}/items/${task.id}`, 'DELETE')).status, 200);
    assert.deepEqual((await call(`${base}/items`)).data, []);
    assert.equal((await call(base, 'DELETE')).status, 200);
    assert.equal((await call(base)).status, 404);
  });
});
