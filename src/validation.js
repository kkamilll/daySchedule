const { MAX_MEMBERS_PER_SPACE } = require('./limits');

const VALID_COLORS = new Set(['default', 'indigo', 'rose', 'emerald', 'amber', 'sky']);
const VALID_CATEGORIES = new Set(['birthday', 'nameday', 'anniversary', 'event']);
const VALID_REPEATS = new Set(['none', 'daily', 'weekdays', 'weekly', 'monthly']);
const VALID_SPACE_TYPES = new Set(['personal', 'couple', 'family', 'team']);

// JSON may hold an object where text is expected, e.g. {"toString":1}, on which String() throws
const asText = (val) => (typeof val === 'string' || typeof val === 'number' ? String(val) : '');
const cleanStr = (val, max = 200) => asText(val).trim().slice(0, max);
const validEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(asText(s));

const validDate = (s) => {
  const str = asText(s);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  if (y < 1970 || y > 2150 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
};

const validDayOfMonth = (month, day, year) => {
  const refYear = Number.isInteger(year) ? year : 2024; // leap year allows Feb 29 for recurring birthdays
  const maxDay = new Date(Date.UTC(refYear, month, 0)).getUTCDate();
  return Number.isInteger(day) && day >= 1 && day <= maxDay;
};

const validTime = (s) => s === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(asText(s));
const validHex = (s) => /^#[0-9a-fA-F]{6}$/.test(asText(s));
const validIsoDate = (s) => {
  const ms = Date.parse(asText(s));
  return !Number.isNaN(ms) && ms >= Date.UTC(1970, 0, 1) && ms <= Date.now() + 120_000;
};

const cleanMembers = (val) => {
  const arr = Array.isArray(val) ? val : typeof val === 'string' ? val.split(',') : [];
  const seen = new Set();
  const out = [];
  for (const raw of arr) {
    const name = cleanStr(raw, 30);
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      out.push(name);
      if (out.length >= MAX_MEMBERS_PER_SPACE) break;
    }
  }
  return out;
};

function toIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function offsetIsoDate(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return toIsoDate(d);
}

function rangeDays(fromIso, toIsoStr) {
  return Math.round((parseIsoDate(toIsoStr) - parseIsoDate(fromIso)) / 86400000) + 1;
}

// Keeps valid, unique dates that are not in the future (one day of slack for time zones)
function cleanPastDates(val, max) {
  if (!Array.isArray(val)) return [];
  const limit = offsetIsoDate(1);
  return [...new Set(val.filter((d) => typeof d === 'string' && validDate(d) && d <= limit))].slice(0, max);
}

function expandRecurringItems(recurringRows, completedSet, fromIso, toIso) {
  if (!recurringRows.length) return [];
  const start = parseIsoDate(fromIso);
  const end = parseIsoDate(toIso);

  const out = [];
  for (const row of recurringRows) {
    const base = parseIsoDate(row.date);
    const baseDow = base.getDay();
    const baseDom = base.getDate();

    for (let cur = new Date(start); cur <= end; cur.setDate(cur.getDate() + 1)) {
      if (cur < base) continue;
      let match = false;
      if (row.repeat === 'daily') match = true;
      else if (row.repeat === 'weekdays') match = cur.getDay() >= 1 && cur.getDay() <= 5;
      else if (row.repeat === 'weekly') match = cur.getDay() === baseDow;
      else if (row.repeat === 'monthly') {
        // A task set for the 31st falls on the last day of shorter months
        const lastDom = new Date(cur.getFullYear(), cur.getMonth() + 1, 0).getDate();
        match = cur.getDate() === Math.min(baseDom, lastDom);
      }

      if (match) {
        const iso = toIsoDate(cur);
        out.push({
          id: row.id,
          date: iso,
          baseDate: row.date,
          title: row.title,
          time: row.time,
          color: row.color,
          notes: row.notes,
          assignee: row.assignee || '',
          repeat: row.repeat,
          done: completedSet.has(`${row.id}:${iso}`),
          created_at: row.created_at
        });
      }
    }
  }
  return out;
}

function computeRoutineStreak(datesSet, todayIso) {
  let streak = 0;
  const cur = parseIsoDate(todayIso);
  if (!datesSet.has(todayIso)) {
    cur.setDate(cur.getDate() - 1);
  }
  while (datesSet.has(toIsoDate(cur))) {
    streak++;
    cur.setDate(cur.getDate() - 1);
  }
  return streak;
}

// Shared by create, edit and import: fields missing from raw are taken from base.
// Returns { value } or { error }.
const NEW_ITEM = { title: '', date: '', time: '', color: 'default', notes: '', assignee: '', repeat: 'none', done: false };

function parseItem(raw, base = NEW_ITEM) {
  const get = (key) => (raw[key] !== undefined ? raw[key] : base[key]);
  const value = {
    date: cleanStr(get('date'), 10),
    title: cleanStr(get('title'), 200),
    time: cleanStr(get('time'), 5),
    color: VALID_COLORS.has(raw.color) ? raw.color : base.color,
    notes: cleanStr(get('notes'), 400),
    assignee: cleanStr(get('assignee'), 30),
    repeat: VALID_REPEATS.has(raw.repeat) ? raw.repeat : base.repeat,
    done: Boolean(get('done'))
  };
  if (!value.title) return { error: 'Title required' };
  if (!validDate(value.date)) return { error: 'Invalid date' };
  if (!validTime(value.time)) return { error: 'Invalid time' };
  return { value };
}

// The same title and time may be planned twice on one day only for different people
const itemKey = (i) => [i.date, i.title.toLowerCase(), i.time || '', i.assignee || '', i.repeat].join('|');

const NEW_DATE = { title: '', category: 'birthday', month: null, day: null, year: null, recurring: true, notes: '' };

function parseImportantDate(raw, base = NEW_DATE) {
  const get = (key) => (raw[key] !== undefined ? raw[key] : base[key]);
  const year = get('year');
  const value = {
    title: cleanStr(get('title'), 120),
    category: VALID_CATEGORIES.has(raw.category) ? raw.category : base.category,
    month: Number(asText(get('month'))),
    day: Number(asText(get('day'))),
    year: year === '' || year === null ? null : Number(asText(year)),
    recurring: Boolean(get('recurring')),
    notes: cleanStr(get('notes'), 400)
  };
  if (!value.title) return { error: 'Title required' };
  if (!Number.isInteger(value.month) || value.month < 1 || value.month > 12) return { error: 'Invalid month' };
  if (value.year !== null && (!Number.isInteger(value.year) || value.year < 1900 || value.year > 2150)) {
    return { error: 'Invalid year' };
  }
  if (!validDayOfMonth(value.month, value.day, value.year)) return { error: 'Invalid day for selected month' };
  // Without a year such a date would never show up in the calendar
  if (!value.recurring && value.year === null) return { error: 'A date that does not repeat needs a year' };
  return { value };
}

module.exports = {
  VALID_SPACE_TYPES,
  asText,
  cleanStr,
  validEmail,
  validDate,
  validHex,
  validIsoDate,
  cleanMembers,
  toIsoDate,
  offsetIsoDate,
  rangeDays,
  cleanPastDates,
  parseItem,
  itemKey,
  parseImportantDate,
  expandRecurringItems,
  computeRoutineStreak
};
