const { offsetIsoDate } = require('./validation');

// Samples are recognised by their full content, so the user's own entry with the same
// title (or a sample they have edited) is never treated as sample data.
const DEMO_ITEMS = [
  { offset: -2, title: 'Morning standup', time: '09:30', color: 'indigo', notes: 'Quick daily team sync', repeat: 'weekdays', done: [-2, -1] },
  { offset: 0, title: 'Gym — upper body', time: '18:00', color: 'sky', notes: 'Bench press, pull-ups, shoulders', repeat: 'none', done: [] },
  { offset: 0, title: 'Buy groceries & meal prep', time: '16:30', color: 'emerald', notes: 'Chicken, veggies, oats, fruit', repeat: 'none', done: [0] },
  { offset: -1, title: 'Read 20 pages', time: '21:30', color: 'default', notes: 'Before bed — no phone', repeat: 'daily', done: [-1] },
  { offset: 1, title: 'Dentist appointment', time: '11:00', color: 'rose', notes: 'Annual checkup', repeat: 'none', done: [] },
  { offset: 3, title: 'Review weekly goals', time: '10:00', color: 'amber', notes: 'Plan next week priorities', repeat: 'weekly', done: [] },
  { offset: 6, title: 'Pay rent & utilities', time: '09:00', color: 'amber', notes: 'Monthly transfer', repeat: 'monthly', done: [] }
];

const DEMO_ROUTINES = [
  { title: 'Drink 2L Water', icon: '💧', color: '#0ea5e9', offsets: [-4, -3, -2, -1, 0] },
  { title: '30 min Workout', icon: '🏃', color: '#10b981', offsets: [-4, -2, -1] },
  { title: 'Read 20 min', icon: '📚', color: '#8b5cf6', offsets: [-3, -2, -1, 0] },
  { title: '10 min Meditation', icon: '🧘', color: '#4f46e5', offsets: [-2, -1] }
];

const DEMO_DATES = [
  { offset: 3, title: "Alex's Birthday", category: 'birthday', year: 1998, recurring: true, notes: 'Pick up gift & cake' },
  { offset: 11, title: 'Wedding Anniversary', category: 'anniversary', year: 2022, recurring: true, notes: 'Book dinner reservation' },
  { offset: 28, title: 'Summer Vacation Flight', category: 'event', year: null, recurring: false, notes: 'Check-in opens 24h before' },
  { offset: 55, title: "Mom's Birthday", category: 'birthday', year: 1971, recurring: true, notes: 'Flowers & family lunch' }
];

const DEMO_HABITS = [
  { key: 'alcohol-free', name: 'Alcohol-Free', icon: '🍺', color: '#10b981', days: 34 },
  { key: 'sugar-free', name: 'No Sweets', icon: '🍬', color: '#f43f5e', days: 9 }
];

const isDemoItem = (i) => DEMO_ITEMS.some((d) => d.title === i.title && d.time === i.time && d.notes === i.notes);
const isDemoRoutine = (r) => DEMO_ROUTINES.some((d) => d.title === r.title && d.icon === r.icon && d.color === r.color);
const isDemoDate = (e) => DEMO_DATES.some((d) => d.title === e.title && d.category === e.category && d.notes === e.notes);
const isDemoHabit = (h) => typeof h.id === 'string' && h.id.startsWith('demo-');

async function loadAll(store, spaceId) {
  const [items, dates, routines, habits] = await Promise.all([
    store.getAllItems(spaceId),
    store.listDates(spaceId),
    store.listRoutines(spaceId),
    store.listHabits(spaceId)
  ]);
  return { items, dates, routines, habits };
}

async function hasDemoData(store, spaceId) {
  const { items, dates, routines, habits } = await loadAll(store, spaceId);
  return habits.some(isDemoHabit) || routines.some(isDemoRoutine) || items.some(isDemoItem) || dates.some(isDemoDate);
}

async function seedDemoData(store, spaceId) {
  const createdAt = new Date().toISOString();
  const existing = await loadAll(store, spaceId);
  const taken = (list, key, value) => list.some((x) => x[key].toLowerCase() === value.toLowerCase());

  for (const { offset, done, ...fields } of DEMO_ITEMS) {
    if (taken(existing.items, 'title', fields.title)) continue;
    const item = { ...fields, date: offsetIsoDate(offset), assignee: '' };
    const created = await store.createItem(spaceId, { ...item, createdAt });
    if (!done.length) continue;
    if (item.repeat === 'none') await store.updateItem(spaceId, created.id, { ...item, done: true });
    else await store.addCompletions(created.id, done.map(offsetIsoDate));
  }

  for (const { offsets, ...fields } of DEMO_ROUTINES) {
    if (taken(existing.routines, 'title', fields.title)) continue;
    const created = await store.createRoutine(spaceId, { ...fields, createdAt });
    await store.addRoutineLogs(created.id, offsets.map(offsetIsoDate));
  }

  for (const { offset, ...fields } of DEMO_DATES) {
    if (taken(existing.dates, 'title', fields.title)) continue;
    const [year, month, day] = offsetIsoDate(offset).split('-').map(Number);
    await store.createDate(spaceId, { ...fields, month, day, year: fields.year ?? year, createdAt });
  }

  for (const { key, days, ...fields } of DEMO_HABITS) {
    const id = `demo-${spaceId}-${key}`;
    if (existing.habits.some((h) => h.id === id)) continue;
    const startDate = new Date(Date.now() - days * 86400000).toISOString();
    await store.createHabit(spaceId, { ...fields, id, startDate, createdAt });
  }
}

async function clearDemoData(store, spaceId) {
  const { items, dates, routines, habits } = await loadAll(store, spaceId);
  for (const i of items.filter(isDemoItem)) await store.deleteItem(spaceId, i.id);
  for (const d of dates.filter(isDemoDate)) await store.deleteDate(spaceId, d.id);
  for (const r of routines.filter(isDemoRoutine)) await store.deleteRoutine(spaceId, r.id);
  for (const h of habits.filter(isDemoHabit)) await store.deleteHabit(spaceId, h.id);
}

module.exports = { hasDemoData, seedDemoData, clearDemoData };
