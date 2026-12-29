const {
  MAX_BACKUP_BYTES,
  MAX_HISTORY_PER_ENTRY,
  MAX_ITEMS_PER_SPACE,
  MAX_DATES_PER_SPACE,
  MAX_HABITS_PER_SPACE,
  MAX_ROUTINES_PER_SPACE
} = require('../limits');
const {
  VALID_SPACE_TYPES,
  cleanStr,
  cleanMembers,
  validHex,
  validIsoDate,
  toIsoDate,
  cleanPastDates,
  parseItem,
  itemKey,
  parseImportantDate
} = require('../validation');
const { generateHabitId, headersFor, json, readBody } = require('../security');
const { broadcast } = require('../live');

const isObject = (val) => Boolean(val) && typeof val === 'object';

async function backupRoutes({ req, res, store, code, sub, space }) {
  if (sub === '/import' && req.method === 'POST') {
    if (space.role !== 'owner') {
      return json(res, 403, { error: 'Only the owner can import backups' });
    }
    const b = await readBody(req, MAX_BACKUP_BYTES);
    const nowIso = new Date().toISOString();
    const imported = { items: 0, dates: 0, habits: 0, routines: 0 };

    // Task assignments point at these names, so they travel with the tasks
    const source = isObject(b.space) ? b.space : {};
    const members = cleanMembers([...space.members, ...cleanMembers(source.members)]);
    if (members.length > space.members.length) {
      const type = space.type === 'personal' && VALID_SPACE_TYPES.has(source.type) ? source.type : space.type;
      await store.updateSpace(code, { name: space.name, color: space.color, type, members });
    }

    if (Array.isArray(b.items)) {
      const existingItems = await store.getAllItems(code);
      const seen = new Set(existingItems.map(itemKey));
      let totalCount = existingItems.length;
      for (const raw of b.items.filter(isObject)) {
        if (totalCount >= MAX_ITEMS_PER_SPACE) break;
        const { value } = parseItem(raw);
        if (!value || seen.has(itemKey(value))) continue;
        seen.add(itemKey(value));
        const created = await store.createItem(code, { ...value, createdAt: nowIso });
        if (value.repeat !== 'none') {
          await store.addCompletions(created.id, cleanPastDates(raw.completedDates, MAX_HISTORY_PER_ENTRY));
        } else if (value.done) {
          await store.updateItem(code, created.id, value);
        }
        totalCount++;
        imported.items++;
      }
    }

    if (Array.isArray(b.dates)) {
      const existingDates = await store.listDates(code);
      const dateKey = (d) => `${d.title.toLowerCase()}|${d.month}|${d.day}`;
      const seen = new Set(existingDates.map(dateKey));
      let totalCount = existingDates.length;
      for (const raw of b.dates.filter(isObject)) {
        if (totalCount >= MAX_DATES_PER_SPACE) break;
        // Older backups may hold one-time dates without a year; keep them as yearly ones
        const { value } = parseImportantDate(raw.year ? raw : { ...raw, recurring: true });
        if (!value || seen.has(dateKey(value))) continue;
        seen.add(dateKey(value));
        await store.createDate(code, { ...value, createdAt: nowIso });
        totalCount++;
        imported.dates++;
      }
    }

    if (Array.isArray(b.habits)) {
      const existingHabits = await store.listHabits(code);
      const seen = new Set(existingHabits.map((h) => h.name.toLowerCase()));
      let totalCount = existingHabits.length;
      for (const raw of b.habits.filter(isObject)) {
        if (totalCount >= MAX_HABITS_PER_SPACE) break;
        const name = cleanStr(raw.name, 100);
        if (!name || seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase());
        const icon = cleanStr(raw.icon || '⚡', 12) || '⚡';
        const color = validHex(raw.color) ? raw.color : '#10b981';
        const startDate = validIsoDate(raw.startDate) ? new Date(raw.startDate).toISOString() : nowIso;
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
      for (const raw of b.routines.filter(isObject)) {
        if (totalCount >= MAX_ROUTINES_PER_SPACE) break;
        const title = cleanStr(raw.title, 80);
        if (!title || seen.has(title.toLowerCase())) continue;
        seen.add(title.toLowerCase());
        const icon = cleanStr(raw.icon || '💧', 12) || '💧';
        const color = validHex(raw.color) ? raw.color : '#1f6f54';
        const created = await store.createRoutine(code, { title, icon, color, createdAt: nowIso });
        await store.addRoutineLogs(created.id, cleanPastDates(raw.logs, MAX_HISTORY_PER_ENTRY));
        totalCount++;
        imported.routines++;
      }
    }

    broadcast(code, { kind: 'import' });
    return json(res, 200, { ok: true, imported });
  }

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

    const fname = `daySchedule_${code}_${toIsoDate(new Date())}.json`;
    res.writeHead(200, headersFor(req, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fname}"`,
      'Cache-Control': 'no-store'
    }));
    return res.end(payload);
  }
}

module.exports = { backupRoutes };
