const { MAX_SSE_PER_SPACE, MAX_SSE_PER_USER, SSE_MAX_AGE_MS } = require('./limits');
const { headersFor, json } = require('./security');

// Live sync (SSE) clients per calendar: spaceId -> Set<{ res, userId, tokenHash }>
const sseClients = new Map();

function broadcast(spaceId, payload = {}) {
  const msg = `event: update\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients.get(spaceId) || []) client.res.write(msg);
}

// Access is checked when a stream opens, so streams must be closed when access is withdrawn
function closeStreams(match, onlySpaceId = null) {
  for (const [spaceId, clients] of sseClients) {
    if (onlySpaceId && spaceId !== onlySpaceId) continue;
    for (const client of clients) {
      if (!match(client)) continue;
      clients.delete(client); // no more writes after end()
      client.res.end();
    }
  }
}

function streamRoutes({ req, res, authUser, code, sub }) {
  if (sub !== '/stream' || req.method !== 'GET') return;

  if (!sseClients.has(code)) sseClients.set(code, new Set());
  const clients = sseClients.get(code);
  // The per-person cap keeps one member from taking every connection
  const own = [...clients].filter((c) => c.userId === authUser.id).length;
  if (clients.size >= MAX_SSE_PER_SPACE || own >= MAX_SSE_PER_USER) {
    return json(res, 429, { error: 'Too many active connections' });
  }
  res.writeHead(200, headersFor(req, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  }));
  res.write('event: connected\ndata: {"ok":true}\n\n');

  const client = { res, userId: authUser.id, tokenHash: authUser.tokenHash };
  clients.add(client);
  res.on('error', () => clients.delete(client));
  const ping = setInterval(() => { if (clients.has(client)) res.write(': ping\n\n'); }, 25000);
  // The browser reconnects by itself, which re-checks the session
  const expiry = setTimeout(() => closeStreams((c) => c === client, code), SSE_MAX_AGE_MS);
  res.on('close', () => {
    clearInterval(ping);
    clearTimeout(expiry);
    clients.delete(client);
    if (clients.size === 0 && sseClients.get(code) === clients) sseClients.delete(code);
  });
}

module.exports = { broadcast, closeStreams, streamRoutes };
