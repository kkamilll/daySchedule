const { MAX_DATES_PER_SPACE } = require('../config');
const { parseImportantDate } = require('../validation');
const { json, readBody } = require('../security');
const { broadcast } = require('../live');

async function datesRoutes({ req, res, store, code, sub }) {
  if (sub === '/dates' && req.method === 'GET') {
    return json(res, 200, await store.listDates(code));
  }

  if (sub === '/dates' && req.method === 'POST') {
    const b = await readBody(req);
    const { value, error } = parseImportantDate(b);
    if (error) return json(res, 400, { error });

    const existingDates = await store.listDates(code);
    if (existingDates.length >= MAX_DATES_PER_SPACE) {
      return json(res, 400, { error: `Maximum of ${MAX_DATES_PER_SPACE} important dates reached` });
    }
    if (existingDates.some((d) => d.title.toLowerCase() === value.title.toLowerCase() && d.month === value.month && d.day === value.day)) {
      return json(res, 409, { error: 'This date is already saved' });
    }

    const created = await store.createDate(code, { ...value, createdAt: new Date().toISOString() });
    broadcast(code, { kind: 'date' });
    return json(res, 201, created);
  }

  const dateMatch = sub.match(/^\/dates\/(\d+)$/);
  if (dateMatch) {
    const id = Number(dateMatch[1]);
    const existing = await store.getDate(code, id);
    if (!existing) return json(res, 404, { error: 'Not found' });

    if (req.method === 'PATCH') {
      const b = await readBody(req);
      const { value, error } = parseImportantDate(b, existing);
      if (error) return json(res, 400, { error });

      await store.updateDate(code, id, value);
      broadcast(code, { kind: 'date' });
      return json(res, 200, { id, ...value, created_at: existing.created_at });
    }

    if (req.method === 'DELETE') {
      await store.deleteDate(code, id);
      broadcast(code, { kind: 'date' });
      return json(res, 200, { ok: true });
    }
  }
}

module.exports = { datesRoutes };
