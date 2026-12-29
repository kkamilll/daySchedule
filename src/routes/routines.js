const { MAX_HISTORY_PER_ENTRY, MAX_ROUTINES_PER_SPACE } = require('../limits');
const {
  cleanStr,
  validDate,
  validHex,
  toIsoDate,
  offsetIsoDate,
  computeRoutineStreak
} = require('../validation');
const { json, readBody } = require('../security');
const { broadcast } = require('../live');

async function routinesRoutes({ req, res, url, store, code, sub }) {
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
}

module.exports = { routinesRoutes };
