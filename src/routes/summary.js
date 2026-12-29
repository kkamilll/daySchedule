const { MAX_HISTORY_PER_ENTRY } = require('../limits');
const { validDate, toIsoDate, expandRecurringItems, computeRoutineStreak } = require('../validation');
const { json } = require('../security');

async function summaryRoutes({ req, res, url, store, code, sub }) {
  if (sub === '/summary' && req.method === 'GET') {
    const now = new Date();
    const yearParam = Number(url.searchParams.get('year'));
    const year = Number.isInteger(yearParam) && yearParam >= 1970 && yearParam <= 2150 ? yearParam : now.getFullYear();
    const todayIso = validDate(url.searchParams.get('today')) ? url.searchParams.get('today') : toIsoDate(now);

    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;
    const { singleRows, recurringRows, completedSet } = await store.getItemsForRange(code, yearStart, yearEnd);

    let expandedRecurring = [];
    if (todayIso >= yearStart) {
      const recEnd = todayIso < yearEnd ? todayIso : yearEnd;
      expandedRecurring = expandRecurringItems(recurringRows, completedSet, yearStart, recEnd);
    }
    const allYearItems = [...singleRows, ...expandedRecurring];

    const routines = await store.listRoutines(code);
    const routineLogs = await store.getRoutineLogsInRange(routines.map((r) => r.id), yearStart, yearEnd);
    const allDates = (await store.listDates(code)).filter((d) => d.recurring || d.year === year);

    const months = Array.from({ length: 12 }, (_, idx) => ({
      month: idx + 1,
      tasksDone: 0,
      tasksTotal: 0,
      tasksPlanned: 0,
      routineCheckins: 0,
      activeDays: 0,
      datesCount: 0
    }));

    const dayActivity = {};
    const ensureDay = (iso) => {
      if (!dayActivity[iso]) dayActivity[iso] = { tasksDone: 0, tasksTotal: 0, routinesDone: 0 };
      return dayActivity[iso];
    };

    for (const item of allYearItems) {
      const mIdx = Number(item.date.slice(5, 7)) - 1;
      if (mIdx < 0 || mIdx > 11) continue;
      const isFutureSingle = item.repeat === 'none' && item.date > todayIso && !item.done;
      if (isFutureSingle) {
        months[mIdx].tasksPlanned++;
      } else {
        months[mIdx].tasksTotal++;
        const da = ensureDay(item.date);
        da.tasksTotal++;
        if (item.done) {
          months[mIdx].tasksDone++;
          da.tasksDone++;
        }
      }
    }

    const routineByMonthMap = new Map();
    for (const r of routines) routineByMonthMap.set(r.id, Array(12).fill(0));
    for (const log of routineLogs) {
      const mIdx = Number(log.date.slice(5, 7)) - 1;
      if (mIdx >= 0 && mIdx <= 11) {
        months[mIdx].routineCheckins++;
        const arr = routineByMonthMap.get(log.routine_id);
        if (arr) arr[mIdx]++;
        ensureDay(log.date).routinesDone++;
      }
    }

    for (const [iso, act] of Object.entries(dayActivity)) {
      if (act.tasksDone > 0 || act.routinesDone > 0) {
        const mIdx = Number(iso.slice(5, 7)) - 1;
        if (mIdx >= 0 && mIdx <= 11) months[mIdx].activeDays++;
      }
    }

    for (const d of allDates) {
      if (d.month >= 1 && d.month <= 12) months[d.month - 1].datesCount++;
    }

    const routinesSummary = await Promise.all(
      routines.map(async (r) => {
        const logsForStreak = await store.getRoutineLogs(r.id, MAX_HISTORY_PER_ENTRY);
        const byMonth = routineByMonthMap.get(r.id) || Array(12).fill(0);
        return {
          id: r.id,
          title: r.title,
          icon: r.icon,
          color: r.color,
          byMonth,
          yearTotal: byMonth.reduce((a, b) => a + b, 0),
          streak: computeRoutineStreak(new Set(logsForStreak), todayIso)
        };
      })
    );

    const totals = months.reduce(
      (acc, m) => {
        acc.tasksDone += m.tasksDone;
        acc.tasksTotal += m.tasksTotal;
        acc.tasksPlanned += m.tasksPlanned;
        acc.routineCheckins += m.routineCheckins;
        acc.activeDays += m.activeDays;
        acc.datesCount += m.datesCount;
        return acc;
      },
      { tasksDone: 0, tasksTotal: 0, tasksPlanned: 0, routineCheckins: 0, activeDays: 0, datesCount: 0 }
    );

    return json(res, 200, { year, totals, months, routines: routinesSummary, dayActivity });
  }
}

module.exports = { summaryRoutes };
