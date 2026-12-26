const { MAX_MEMBERS_PER_SPACE } = require('./config');

const VALID_COLORS = new Set(['default', 'indigo', 'rose', 'emerald', 'amber', 'sky']);
const VALID_CATEGORIES = new Set(['birthday', 'nameday', 'anniversary', 'event']);
const VALID_REPEATS = new Set(['none', 'daily', 'weekdays', 'weekly', 'monthly']);
const VALID_SPACE_TYPES = new Set(['personal', 'couple', 'family', 'team']);

const cleanStr = (val, max = 200) => String(val ?? '').trim().slice(0, max);
const validEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || ''));

const validDate = (s) => {
  const str = String(s || '');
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

const validTime = (s) => s === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s));
const validHex = (s) => /^#[0-9a-fA-F]{6}$/.test(String(s || ''));
const validIsoDate = (s) => {
  const ms = Date.parse(String(s || ''));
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

module.exports = {
  VALID_COLORS,
  VALID_CATEGORIES,
  VALID_REPEATS,
  VALID_SPACE_TYPES,
  cleanStr,
  validEmail,
  validDate,
  validDayOfMonth,
  validTime,
  validHex,
  validIsoDate,
  cleanMembers,
  toIsoDate,
  offsetIsoDate,
  rangeDays,
  cleanPastDates,
  expandRecurringItems,
  computeRoutineStreak
};
