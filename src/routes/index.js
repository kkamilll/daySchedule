const { json } = require('../security');
const { streamRoutes } = require('../live');
const { spacesRoutes, spaceRoutes } = require('./spaces');
const { itemsRoutes } = require('./items');
const { datesRoutes } = require('./dates');
const { habitsRoutes } = require('./habits');
const { routinesRoutes } = require('./routines');
const { summaryRoutes } = require('./summary');
const { backupRoutes } = require('./backup');

// Every route here runs only for members of the calendar in the URL
const SPACE_ROUTES = [
  spaceRoutes,
  streamRoutes,
  itemsRoutes,
  datesRoutes,
  habitsRoutes,
  routinesRoutes,
  summaryRoutes,
  backupRoutes
];

// A route that does not match the request returns without responding, so the next one is tried
async function runRoutes(routes, ctx) {
  for (const route of routes) {
    await route(ctx);
    if (ctx.res.headersSent) return true;
  }
  return false;
}

// Calendar API for a signed-in user. The browser demo runs it too, with its own store.
async function calendarApi(ctx) {
  const { res, p, store, authUser } = ctx;
  if (await runRoutes([spacesRoutes], ctx)) return;

  const match = p.match(/^\/api\/spaces\/([A-Za-z0-9_-]{2,40})(\/.*)?$/);
  if (match) {
    const code = match[1];
    const space = await store.getAuthorizedSpace(code, authUser.id);
    if (!space) return json(res, 404, { error: 'Access denied or calendar not found' });
    if (await runRoutes(SPACE_ROUTES, { ...ctx, code, space, sub: match[2] || '' })) return;
  }
  json(res, 404, { error: 'Not found' });
}

module.exports = { calendarApi };
