const http = require('http');
const { checkSameOrigin, getClientIp, checkRateLimit, json } = require('./security');
const { getAuthUser } = require('./session');
const { serveStatic } = require('./static');
const { authRoutes } = require('./routes/auth');
const { calendarApi } = require('./routes');

async function handleApi(ctx) {
  const { req, res, p, ip, store } = ctx;

  // Healthcheck for hosting platforms
  if (p === '/api/health' && req.method === 'GET') {
    return json(res, 200, { ok: true, db: store.kind });
  }
  if (!checkRateLimit('api', ip, 1200, 60 * 1000)) {
    return json(res, 429, { error: 'Too many requests. Please slow down.' });
  }
  await authRoutes(ctx);
  if (res.headersSent) return;

  // Everything below requires a signed-in user
  const authUser = await getAuthUser(store, req);
  if (!authUser) return json(res, 401, { error: 'Authentication required' });
  if (!checkRateLimit('api-user', authUser.id, 300, 60 * 1000)) {
    return json(res, 429, { error: 'Too many requests. Please slow down.' });
  }
  await calendarApi({ ...ctx, authUser });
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
