// In-memory store with the methods the calendar routes use. Nothing is saved: a reload starts over.
const byText = (a, b) => a.localeCompare(b, 'en');

function createTable() {
  let rows = [];
  const find = (spaceId, id) => rows.find((r) => r.spaceId === spaceId && r.value.id === id);
  return {
    list: (spaceId) => rows.filter((r) => r.spaceId === spaceId).map((r) => ({ ...r.value })),
    get(spaceId, id) {
      const row = find(spaceId, id);
      return row ? { ...row.value } : null;
    },
    add(spaceId, value) {
      rows.push({ spaceId, value });
      return { ...value };
    },
    update: (spaceId, id, changes) => Object.assign(find(spaceId, id).value, changes),
    remove: (spaceId, id) => { rows = rows.filter((r) => r !== find(spaceId, id)); },
    clear: (spaceId) => { rows = rows.filter((r) => r.spaceId !== spaceId); }
  };
}

// Days on which a repeating task or a routine was done: entry id -> Set of dates
function createDayLog() {
  const days = new Map();
  const of = (id) => days.get(id) || days.set(id, new Set()).get(id);
  return { of, remove: (id) => days.delete(id) };
}

function createMemoryStore(users) {
  let lastId = 0;
  const nextId = () => ++lastId;
  const spaces = new Map();
  const items = createTable();
  const dates = createTable();
  const habits = createTable();
  const routines = createTable();
  const completions = createDayLog();
  const routineLogs = createDayLog();

  const roleOf = (space, userId) => space?.roles.get(userId);
  const byInviteCode = (code) => [...spaces.values()].find((s) => s.inviteCode === code);
  const inRange = (from, to) => (day) => day >= from && day <= to;

  function serializeSpace(space, userId) {
    const { roles, inviteCode, ...fields } = space;
    const role = roles.get(userId);
    const joinedUsers = users
      .filter((u) => roles.has(u.id))
      .map((u) => ({ id: u.id, name: u.name, role: roles.get(u.id) }))
      .sort((a, b) => (b.role === 'owner') - (a.role === 'owner') || byText(a.name, b.name));
    return { ...fields, role, inviteCode: role === 'owner' ? inviteCode : null, joinedUsers };
  }

  return {
    // Spaces
    inviteCodeExists: async (code) => Boolean(byInviteCode(code)),
    async createSpace({ id, name, color, type, members, ownerId, inviteCode, createdAt }) {
      spaces.set(id, { id, name, color, type, members, inviteCode, created_at: createdAt, roles: new Map([[ownerId, 'owner']]) });
    },
    async addSpaceMember(spaceId, userId, role) {
      const { roles } = spaces.get(spaceId);
      if (!roles.has(userId)) roles.set(userId, role);
    },
    countSpaceMembers: async (spaceId) => spaces.get(spaceId).roles.size,
    listUserSpaces: async (userId) =>
      [...spaces.values()].filter((s) => roleOf(s, userId)).map((s) => serializeSpace(s, userId)),
    async getAuthorizedSpace(spaceId, userId) {
      const space = spaces.get(spaceId);
      return roleOf(space, userId) ? serializeSpace(space, userId) : null;
    },
    getSpaceIdByInviteCode: async (code) => byInviteCode(code)?.id ?? null,
    updateSpace: async (spaceId, changes) => { Object.assign(spaces.get(spaceId), changes); },
    updateSpaceInviteCode: async (spaceId, inviteCode) => { spaces.get(spaceId).inviteCode = inviteCode; },
    removeSpaceMember: async (spaceId, userId) => { spaces.get(spaceId).roles.delete(userId); },
    async deleteSpace(spaceId) {
      for (const item of items.list(spaceId)) completions.remove(item.id);
      for (const routine of routines.list(spaceId)) routineLogs.remove(routine.id);
      for (const table of [items, dates, habits, routines]) table.clear(spaceId);
      spaces.delete(spaceId);
    },

    // Items
    async getItemsForRange(spaceId, from, to) {
      const all = items.list(spaceId);
      const recurringRows = all.filter((i) => i.repeat !== 'none' && i.date <= to);
      const done = recurringRows.flatMap((i) => [...completions.of(i.id)].filter(inRange(from, to)).map((day) => `${i.id}:${day}`));
      return {
        singleRows: all.filter((i) => i.repeat === 'none' && inRange(from, to)(i.date)),
        recurringRows,
        completedSet: new Set(done)
      };
    },
    getAllItems: async (spaceId) => items.list(spaceId),
    createItem: async (spaceId, { date, title, time, color, notes, assignee, repeat, createdAt }) =>
      items.add(spaceId, { id: nextId(), date, title, time, color, notes, assignee, repeat, done: false, created_at: createdAt }),
    getItem: async (spaceId, id) => items.get(spaceId, id),
    async setItemCompletion(itemId, date, done) {
      if (done) completions.of(itemId).add(date);
      else completions.of(itemId).delete(date);
    },
    listCompletions: async (spaceId) =>
      items.list(spaceId).flatMap((i) => [...completions.of(i.id)].map((date) => ({ item_id: i.id, date }))),
    addCompletions: async (itemId, days) => { days.forEach((day) => completions.of(itemId).add(day)); },
    updateItem: async (spaceId, id, { date, title, time, color, notes, assignee, repeat, done }) => {
      items.update(spaceId, id, { date, title, time, color, notes, assignee, repeat, done });
    },
    async deleteItem(spaceId, id) {
      completions.remove(id);
      items.remove(spaceId, id);
    },

    // Dates
    listDates: async (spaceId) =>
      dates.list(spaceId).sort((a, b) => a.month - b.month || a.day - b.day || byText(a.title, b.title)),
    createDate: async (spaceId, { title, category, month, day, year, recurring, notes, createdAt }) =>
      dates.add(spaceId, { id: nextId(), title, category, month, day, year, recurring, notes, created_at: createdAt }),
    getDate: async (spaceId, id) => dates.get(spaceId, id),
    updateDate: async (spaceId, id, changes) => { dates.update(spaceId, id, changes); },
    deleteDate: async (spaceId, id) => { dates.remove(spaceId, id); },

    // Habits
    listHabits: async (spaceId) => habits.list(spaceId),
    createHabit: async (spaceId, { id, name, icon, color, startDate, resetHistory = [], createdAt }) =>
      habits.add(spaceId, { id, name, icon, color, startDate, resetHistory, created_at: createdAt }),
    getHabit: async (spaceId, id) => habits.get(spaceId, id),
    updateHabit: async (spaceId, id, changes) => { habits.update(spaceId, id, changes); },
    deleteHabit: async (spaceId, id) => { habits.remove(spaceId, id); },

    // Routines
    listRoutines: async (spaceId) => routines.list(spaceId),
    getRoutineLogs: async (routineId, limit) => [...routineLogs.of(routineId)].sort().reverse().slice(0, limit),
    getRoutineLogsInRange: async (routineIds, from, to) =>
      routineIds.flatMap((id) => [...routineLogs.of(id)].filter(inRange(from, to)).map((date) => ({ routine_id: id, date }))),
    createRoutine: async (spaceId, { title, icon, color, createdAt }) =>
      routines.add(spaceId, { id: nextId(), title, icon, color, created_at: createdAt }),
    getRoutine: async (spaceId, id) => routines.get(spaceId, id),
    async toggleRoutineLog(routineId, date) {
      const log = routineLogs.of(routineId);
      if (log.delete(date)) return false;
      log.add(date);
      return true;
    },
    addRoutineLogs: async (routineId, days) => { days.forEach((day) => routineLogs.of(routineId).add(day)); },
    updateRoutine: async (spaceId, id, changes) => { routines.update(spaceId, id, changes); },
    async deleteRoutine(spaceId, id) {
      routineLogs.remove(id);
      routines.remove(spaceId, id);
    }
  };
}

module.exports = { createMemoryStore };
