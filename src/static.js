const fs = require('fs');
const path = require('path');
const { PUBLIC_DIR } = require('./config');
const { headersFor } = require('./security');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

// Serves known file types from public/ and nothing outside it
async function serveStatic({ req, res, p }) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return;
  const filePath = path.resolve(PUBLIC_DIR, '.' + (p === '/' ? '/index.html' : p));
  const type = MIME[path.extname(filePath)];
  if (!type || !filePath.startsWith(PUBLIC_DIR + path.sep)) return;
  const stat = await fs.promises.stat(filePath).catch(() => null);
  if (!stat || !stat.isFile()) return;

  const etag = `"${stat.size.toString(36)}-${Math.floor(stat.mtimeMs).toString(36)}"`;
  const headers = headersFor(req, { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: etag });
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  const content = await fs.promises.readFile(filePath);
  res.writeHead(200, { ...headers, 'Content-Length': content.length });
  res.end(req.method === 'HEAD' ? undefined : content);
}

module.exports = { serveStatic };
