const http = require('http');
const { checkSameOrigin, getClientIp, checkRateLimit, json } = require('./security');
const { getAuthUser } = require('./session');
const { streamRoutes } = require('./live');
const { serveStatic } = require('./static');
const { authRoutes } = require('./routes/auth');
const { spacesRoutes, spaceRoutes } = require('./routes/spaces');
const { backupRoutes } = require('./routes/backup');
const { itemsRoutes } = require('./routes/items');
const { datesRoutes } = require('./routes/dates');
const { habitsRoutes } = require('./routes/habits');
const { routinesRoutes } = require('./routes/routines');
const { summaryRoutes } = require('./routes/summary');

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

async function handleApi(ctx) {
  const { req, res, p, ip, store } = ctx;

  // Healthcheck for hosting platforms
  if (p === '/api/health' && req.method === 'GET') {
    return json(res, 200, { ok: true, db: store.kind });
  }
  if (await runRoutes([authRoutes], ctx)) return;

  // Everything below requires a signed-in user
  if (!checkRateLimit('api', ip, 1200, 60 * 1000)) {
    return json(res, 429, { error: 'Too many requests. Please slow down.' });
  }
  const authUser = await getAuthUser(store, req);
  if (!authUser) return json(res, 401, { error: 'Authentication required' });
  if (!checkRateLimit('api-user', authUser.id, 300, 60 * 1000)) {
    return json(res, 429, { error: 'Too many requests. Please slow down.' });
  }
  if (await runRoutes([spacesRoutes], { ...ctx, authUser })) return;

  const match = p.match(/^\/api\/spaces\/([A-Za-z0-9_-]{2,40})(\/.*)?$/);
  if (match) {
    const code = match[1];
    const space = await store.getAuthorizedSpace(code, authUser.id);
    if (!space) return json(res, 404, { error: 'Access denied or calendar not found' });
    if (await runRoutes(SPACE_ROUTES, { ...ctx, authUser, code, space, sub: match[2] || '' })) return;
  }
  json(res, 404, { error: 'Not found' });
}

async function handleRequest(req, res, store) {
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    return json(res, 400, { error: 'Invalid URL' });
  }
  const ctx = { req, res, url, p: url.pathname, ip: getClientIp(req), store };

  // CSRF protection for state-changing requests
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method) && !checkSameOrigin(req)) {
    return json(res, 403, { error: 'Invalid request origin' });
  }
  if (ctx.p.startsWith('/api/')) return handleApi(ctx);

  await serveStatic(ctx);
  if (!res.headersSent) json(res, 404, { error: 'Not found' });
}

function handleError(err, req, res) {
  if (res.headersSent) {
    console.error('[Server Error]', err);
    return res.destroy();
  }
  const status = err && Number.isInteger(err.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) {
    console.error('[Server Error]', err);
    return json(res, 500, { error: 'Server error' });
  }
  // Do not keep reading an oversized upload
  if (status === 413) res.on('finish', () => req.destroy());
  json(res, status, { error: err.message || 'Bad request' }, status === 413 ? { Connection: 'close' } : {});
}

function createServer(store) {
  const server = http.createServer((req, res) => {
    handleRequest(req, res, store).catch((err) => handleError(err, req, res));
  });
  // Drop clients that send headers or bodies too slowly (live streams are not affected)
  server.headersTimeout = 15_000;
  server.requestTimeout = 60_000;
  return server;
}

module.exports = { createServer };
