// Answers the app's /api requests inside the page, using the same routes as the server
const { calendarApi } = require('../src/routes');
const { seedDemoData } = require('../src/demo');
const { offsetIsoDate } = require('../src/validation');
const { json } = require('./security');
const { createMemoryStore } = require('./store');

const USERS = [{ id: 1, name: 'Sam', email: 'sam@example.com' }, { id: 2, name: 'Emma', email: 'emma@example.com' }];
const [visitor, guest] = USERS;

const FAMILY_ITEMS = [
  { offset: 0, title: 'Walk the dog', time: '07:30', color: 'emerald', assignee: 'Emma', repeat: 'daily' },
  { offset: 0, title: 'Pick up the parcel', time: '17:00', color: 'amber', assignee: 'Sam', repeat: 'none' },
  { offset: 1, title: 'Dinner with grandma', time: '18:30', color: 'rose', assignee: '', repeat: 'none' },
  { offset: 2, title: 'Water the plants', time: '', color: 'sky', assignee: 'Sam', repeat: 'weekly' }
];

async function createDemoStore() {
  const store = createMemoryStore(USERS);
  const createdAt = new Date().toISOString();
  const space = { color: '#1f6f54', type: 'personal', members: [], ownerId: visitor.id, createdAt };

  await store.createSpace({ ...space, id: 'sp_personal', name: 'My Calendar', inviteCode: 'DEMO22PERSONAL' });
  await seedDemoData(store, 'sp_personal');

  await store.createSpace({
    ...space, id: 'sp_family', name: 'Family', color: '#c98a1b', type: 'family', members: ['Sam', 'Emma'], inviteCode: 'DEMO22FAMILY'
  });
  await store.addSpaceMember('sp_family', guest.id, 'member');
  for (const { offset, ...item } of FAMILY_ITEMS) {
    await store.createItem('sp_family', { ...item, notes: '', date: offsetIsoDate(offset), createdAt });
  }
  return store;
}

const ready = createDemoStore();

async function answer(url, { method = 'GET', body } = {}) {
  let status = 200;
  let content = '';
  const res = {
    headersSent: false,
    writeHead(code) { status = code; this.headersSent = true; },
    end(text) { content = text; }
  };
  const ctx = { req: { method, body }, res, url, p: url.pathname, ip: 'demo', store: await ready, authUser: visitor };
  try {
    if (ctx.p === '/api/auth/me') json(res, 200, { authenticated: true, registrationDisabled: true, user: visitor });
    else if (ctx.p.startsWith('/api/auth/')) json(res, 403, { error: 'Accounts are not available in the demo' });
    else await calendarApi(ctx);
  } catch (err) {
    json(res, err.status || 500, { error: err.status ? err.message : 'Server error' });
  }
  return new Response(content, { status, headers: { 'Content-Type': 'application/json' } });
}

window.fetch = (path, options) => answer(new URL(path, location.origin), options);

window.EventSource = class extends EventTarget {
  constructor() {
    super();
    setTimeout(() => this.dispatchEvent(new Event('connected')));
  }

  close() {}
};
