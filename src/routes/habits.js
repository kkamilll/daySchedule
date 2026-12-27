const { MAX_HISTORY_PER_ENTRY, MAX_HABITS_PER_SPACE } = require('../config');
const { cleanStr, validHex, validIsoDate } = require('../validation');
const { generateHabitId, json, readBody } = require('../security');
const { broadcast } = require('../live');

async function habitsRoutes({ req, res, store, code, sub }) {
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
}

module.exports = { habitsRoutes };
