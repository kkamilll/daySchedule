const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp } = require('./helpers');

describe('Backup and sample data', () => {
  let app;
  let user;
  before(async () => {
    app = await startApp();
    user = await app.newUser('Alice');
  });
  after(() => app?.stop());

  const post = (path, body) => user.call(user.base + path, 'POST', body);

  // Imports a backup into a new calendar and returns that calendar's own export
  async function restore(backup) {
    const { data: copy } = await user.call('/api/spaces', 'POST', { name: 'Copy' });
    const base = `/api/spaces/${copy.id}`;
    const { status, data } = await user.call(`${base}/import`, 'POST', backup);
    assert.equal(status, 200);
    return { base, imported: data.imported, content: (await user.call(`${base}/export`)).data };
  }

  it('keeps everything through export and import, and skips it the second time', async () => {
    await user.call(user.base, 'PATCH', { type: 'family', members: ['Ann', 'Ben'] });
    const walk = { title: 'Walk the dog', date: '2026-03-02', time: '07:00' };
    await post('/items', { ...walk, assignee: 'Ann' });
    await post('/items', { ...walk, assignee: 'Ben' });
    const { data: rent } = await post('/items', { title: 'Rent', date: '2026-01-31', repeat: 'monthly' });
    await user.call(`${user.base}/items/${rent.id}`, 'PATCH', { done: true, occurrenceDate: '2026-02-28' });
    await post('/dates', { title: 'Flight', month: 7, day: 1, year: 2027, recurring: false, category: 'event' });
    const { data: routine } = await post('/routines', { title: 'Stretch' });
    await post(`/routines/${routine.id}/toggle`, { date: '2026-01-05' });
    const { data: habit } = await post('/habits', { name: 'No sugar' });
    await post(`/habits/${habit.id}/reset`);

    const { data: backup } = await user.call(`${user.base}/export`);
    const { base, imported, content } = await restore(backup);

    assert.deepEqual(imported, { items: 3, dates: 1, habits: 1, routines: 1 });
    assert.deepEqual([content.space.type, content.space.members], ['family', ['Ann', 'Ben']]);
    const dogWalkers = content.items.filter((i) => i.title === walk.title).map((i) => i.assignee);
    assert.deepEqual(dogWalkers.sort(), ['Ann', 'Ben']);
    assert.deepEqual(content.items.find((i) => i.title === 'Rent').completedDates, ['2026-02-28']);
    assert.deepEqual([content.dates[0].year, content.dates[0].recurring], [2027, false]);
    assert.deepEqual(content.routines[0].logs, ['2026-01-05']);
    assert.equal(content.habits[0].resetHistory.length, 1);

    const again = await user.call(`${base}/import`, 'POST', backup);
    assert.deepEqual(again.data.imported, { items: 0, dates: 0, habits: 0, routines: 0 });
  });

  it('skips broken records and keeps the valid ones', async () => {
    const { imported, content } = await restore({
      space: 'nonsense',
      items: [null, 5, { title: 'No date' }, { title: 'Good', date: '2026-01-01', color: 'nope' }],
      dates: [{ title: 'Old one-time date', month: 5, day: 5, recurring: false }, { title: 'Bad', month: 13, day: 1 }],
      habits: 'nonsense',
      routines: [{ title: 'Read', logs: ['2026-01-01', 'x', '2999-01-01'] }]
    });
    assert.deepEqual(imported, { items: 1, dates: 1, habits: 0, routines: 1 });
    assert.equal(content.items[0].color, 'default');
    assert.equal(content.dates[0].recurring, true);
    assert.deepEqual(content.routines[0].logs, ['2026-01-01']);
  });

  it('removing sample data keeps your own entries with the same name', async () => {
    await post('/items', { title: 'Read 20 pages', date: '2026-03-01' });
    await post('/demo');
    assert.equal((await user.call(user.base)).data.hasDemoData, true);
    await user.call(`${user.base}/demo`, 'DELETE');
    assert.equal((await user.call(user.base)).data.hasDemoData, false);
    const { data: items } = await user.call(`${user.base}/items`);
    assert.ok(items.some((i) => i.title === 'Read 20 pages'));
  });
});
