const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp } = require('./helpers');

const isoDay = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

describe('Tasks, dates, streaks and routines', () => {
  let app;
  let user;
  before(async () => {
    app = await startApp();
    user = await app.newUser('Alice');
  });
  after(() => app?.stop());

  const post = (path, body) => user.call(user.base + path, 'POST', body);
  const patch = (path, body) => user.call(user.base + path, 'PATCH', body);
  const get = (path) => user.call(user.base + path);

  it('rejects impossible values and too long ranges', async () => {
    assert.equal((await post('/items', { title: 'Bad', date: '2026-02-31' })).status, 400);
    assert.equal((await post('/items', { title: 'Bad', date: '2026-02-01', time: '25:00' })).status, 400);
    assert.equal((await post('/items', { title: ' ', date: '2026-02-01' })).status, 400);
    assert.equal((await post('/dates', { title: 'Bad', month: 2, day: 30 })).status, 400);
    assert.equal((await post('/habits', { name: 'Bad', startDate: `${isoDay(3)}T00:00:00Z` })).status, 400);
    assert.equal((await get('/items?from=1970-01-01&to=2150-12-31')).status, 400);
  });

  it('refuses an exact duplicate, also of a repeating task', async () => {
    const single = { title: 'Dentist', date: '2026-04-10', time: '14:00' };
    assert.equal((await post('/items', single)).status, 201);
    assert.equal((await post('/items', { ...single, title: 'DENTIST' })).status, 409);
    assert.equal((await post('/items', { ...single, assignee: 'Ben' })).status, 201);

    const series = { title: 'Standup', date: '2026-04-10', repeat: 'weekdays' };
    assert.equal((await post('/items', series)).status, 201);
    assert.equal((await post('/items', series)).status, 409);
  });

  it('edits only the fields it was given and deletes a task', async () => {
    const { data: task } = await post('/items', { title: 'Call mom', date: '2026-04-11', time: '10:00', notes: 'Birthday' });
    const { data: edited } = await patch(`/items/${task.id}`, { date: '2026-04-12', done: true });
    assert.deepEqual([edited.title, edited.date, edited.time, edited.notes, edited.done], ['Call mom', '2026-04-12', '10:00', 'Birthday', true]);
    assert.equal((await patch(`/items/${task.id}`, { title: '' })).status, 400);
    assert.equal((await user.call(`${user.base}/items/${task.id}`, 'DELETE')).status, 200);
    assert.equal((await patch(`/items/${task.id}`, { done: false })).status, 404);
  });

  it('completes single occurrences, only on days the task repeats', async () => {
    const { data: rent } = await post('/items', { title: 'Rent', date: '2026-01-31', repeat: 'monthly' });
    const february = async () => (await get('/items?from=2026-02-01&to=2026-02-28')).data.filter((i) => i.title === 'Rent');
    assert.deepEqual((await february()).map((i) => [i.date, i.done]), [['2026-02-28', false]]);

    const complete = (occurrenceDate) => patch(`/items/${rent.id}`, { done: true, occurrenceDate });
    assert.equal((await complete('2026-02-10')).status, 400);
    assert.equal((await complete('2026-02-28')).status, 200);
    assert.equal((await february())[0].done, true);
    const march = await get('/items?from=2026-03-31&to=2026-03-31');
    assert.equal(march.data.find((i) => i.title === 'Rent').done, false);
  });

  it('requires a year for a date that does not repeat', async () => {
    assert.equal((await post('/dates', { title: 'Flight', month: 7, day: 1, recurring: false })).status, 400);
    const { status, data: flight } = await post('/dates', { title: 'Flight', month: 7, day: 1, year: 2027, recurring: false });
    assert.equal(status, 201);
    assert.equal((await patch(`/dates/${flight.id}`, { year: null })).status, 400);
    assert.equal((await patch(`/dates/${flight.id}`, { year: null, recurring: true })).status, 200);
    assert.equal((await post('/dates', { title: 'Leap birthday', month: 2, day: 29 })).status, 201);
  });

  it('resets a streak and keeps its history', async () => {
    const startDate = `${isoDay(-10)}T08:00:00.000Z`;
    const { data: habit } = await post('/habits', { name: 'No sugar', startDate });
    const { data: reset } = await post(`/habits/${habit.id}/reset`);
    assert.deepEqual(reset.resetHistory, [{ date: startDate }]);
    assert.ok(reset.startDate > startDate);
    assert.equal((await post('/habits', { name: 'no sugar' })).status, 409);
  });

  it('counts routine check-ins and shows them in the summary', async () => {
    const { data: routine } = await post('/routines', { title: 'Stretch' });
    const toggle = (date) => post(`/routines/${routine.id}/toggle`, { date, today: '2026-01-07' });
    await toggle('2026-01-05');
    await toggle('2026-01-06');
    assert.deepEqual((await toggle('2026-01-07')).data, { id: routine.id, date: '2026-01-07', done: true, streak: 3 });
    assert.equal((await toggle('2026-01-07')).data.streak, 2);
    assert.equal((await toggle(isoDay(5))).status, 400);

    const { data: summary } = await get('/summary?year=2026&today=2026-01-31');
    assert.equal(summary.totals.routineCheckins, 2);
    assert.equal(summary.months[0].routineCheckins, 2);
  });
});
