// Browser stand-in for src/security.js: the same helpers without Node.js and without a network
const randomHex = (bytes) =>
  [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');

const httpError = (status, message) => Object.assign(new Error(message), { status });

async function readBody(req) {
  if (!req.body) return {};
  const parsed = JSON.parse(req.body);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw httpError(400, 'Invalid JSON object');
  return parsed;
}

function json(res, status, data) {
  res.writeHead(status);
  res.end(JSON.stringify(data));
}

module.exports = {
  uniqueInviteCode: async () => randomHex(6).toUpperCase(),
  generateSpaceId: () => `sp_${randomHex(8)}`,
  generateHabitId: () => `h_${randomHex(6)}`,
  checkRateLimit: () => true,
  headersFor: () => ({}),
  json,
  readBody
};
