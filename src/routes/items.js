const { MAX_RANGE_DAYS, MAX_ITEMS_PER_DAY, MAX_ITEMS_PER_SPACE } = require('../limits');
const { validDate, rangeDays, parseItem, itemKey, expandRecurringItems } = require('../validation');
const { json, readBody } = require('../security');
const { broadcast } = require('../live');

async function itemsRoutes({ req, res, url, store, code, sub }) {
  if (sub === '/items' && req.method === 'GET') {
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    let result;
    if (from !== null || to !== null) {
      if (!validDate(from) || !validDate(to) || from > to || rangeDays(from, to) > MAX_RANGE_DAYS) {
        return json(res, 400, { error: `Invalid date range (max ${MAX_RANGE_DAYS} days)` });
      }
      const { singleRows, recurringRows, completedSet } = await store.getItemsForRange(code, from, to);
      result = [...singleRows, ...expandRecurringItems(recurringRows, completedSet, from, to)];
    } else {
      result = await store.getAllItems(code);
    }
    result.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      if (a.done !== b.done) return a.done ? 1 : -1;
      if ((a.time === '') !== (b.time === '')) return a.time === '' ? 1 : -1;
      if (a.time !== b.time) return a.time.localeCompare(b.time);
      return a.id - b.id;
    });
    return json(res, 200, result);
  }

  if (sub === '/items' && req.method === 'POST') {
    const b = await readBody(req);
    const { value, error } = parseItem(b);
    if (error) return json(res, 400, { error });

    const existingDay = await store.getItemsForRange(code, value.date, value.date);
    if (existingDay.singleRows.length >= MAX_ITEMS_PER_DAY) {
      return json(res, 400, { error: `Daily task limit (${MAX_ITEMS_PER_DAY}) reached for this date` });
    }
    const allSpaceItems = await store.getAllItems(code);
    if (allSpaceItems.length >= MAX_ITEMS_PER_SPACE) {
      return json(res, 400, { error: `Calendar task limit (${MAX_ITEMS_PER_SPACE}) reached` });
    }
    const key = itemKey(value);
    if ([...existingDay.singleRows, ...existingDay.recurringRows].some((i) => itemKey(i) === key)) {
      return json(res, 409, { error: 'This task already exists on that date' });
    }

    const created = await store.createItem(code, { ...value, createdAt: new Date().toISOString() });
    broadcast(code, { kind: 'item' });
    return json(res, 201, created);
  }

  const itemMatch = sub.match(/^\/items\/(\d+)$/);
  if (itemMatch) {
    const id = Number(itemMatch[1]);
    const existing = await store.getItem(code, id);
    if (!existing) return json(res, 404, { error: 'Not found' });

    if (req.method === 'PATCH') {
      const b = await readBody(req);
      if (existing.repeat !== 'none' && b.done !== undefined && b.occurrenceDate !== undefined) {
        const day = b.occurrenceDate;
        if (!validDate(day) || !expandRecurringItems([existing], new Set(), day, day).length) {
          return json(res, 400, { error: 'This task does not repeat on that date' });
        }
        await store.setItemCompletion(id, b.occurrenceDate, !!b.done);
        broadcast(code, { kind: 'item' });
        return json(res, 200, {
          ...existing,
          date: b.occurrenceDate,
          baseDate: existing.date,
          done: !!b.done
        });
      }

      const { value, error } = parseItem(b, existing);
      if (error) return json(res, 400, { error });

      await store.updateItem(code, id, value);
      broadcast(code, { kind: 'item' });
      return json(res, 200, { id, ...value, created_at: existing.created_at });
    }

    if (req.method === 'DELETE') {
      await store.deleteItem(code, id);
      broadcast(code, { kind: 'item' });
      return json(res, 200, { ok: true });
    }
  }
}

module.exports = { itemsRoutes };
