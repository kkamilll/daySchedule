const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const CAT_EMOJI = { birthday: '🎂', nameday: '💐', anniversary: '❤️', event: '⭐' };
const REPEAT_LABELS = { none: '', daily: 'Daily', weekdays: 'Mon-Fri', weekly: 'Weekly', monthly: 'Monthly' };
const CHECK_ICON = '<svg class="ico" viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10.5 4 4 8-9"/></svg>';
const DEFAULT_COLOR = '#1f6f54';
const ROUTINE_ICONS = ['💧', '🏃', '📚', '🧘', '🥗', '💊', '🛏️', '💻', '🚶', '✍️'];

const HABIT_ACHIEVEMENTS = [
  { id: 'day1', reqDays: 1, icon: '🌱', label: '1 day' },
  { id: 'day3', reqDays: 3, icon: '🔥', label: '3 days' },
  { id: 'week1', reqDays: 7, icon: '🏆', label: '1 week' },
  { id: 'week2', reqDays: 14, icon: '⚡', label: '2 weeks' },
  { id: 'month1', reqDays: 30, icon: '💎', label: '1 month' },
  { id: 'month2', reqDays: 60, icon: '🛡️', label: '2 months' },
  { id: 'month3', reqDays: 90, icon: '🔮', label: '3 months' },
  { id: 'days100', reqDays: 100, icon: '👑', label: '100 days' },
  { id: 'month6', reqDays: 180, icon: '🌟', label: '6 months' },
  { id: 'year1', reqDays: 365, icon: '⭐️', label: '1 year' },
  { id: 'year2', reqDays: 730, icon: '🚀', label: '2 years' },
  { id: 'year3', reqDays: 1095, icon: '🏛️', label: '3 years' },
  { id: 'year5', reqDays: 1825, icon: '🐉', label: '5 years' },
  { id: 'year10', reqDays: 3650, icon: '🌌', label: '10 years' }
];

const SPACE_TYPES = {
  personal: { color: '#1f6f54', hint: '' },
  couple: { color: '#c23b5a', hint: 'Alex, Emma' },
  family: { color: '#c98a1b', hint: 'Mom, Dad, Kate' },
  team: { color: '#3b6fb6', hint: 'John, Sara, Mark' }
};

const HABIT_PRESETS = [
  { name: 'No sweets', icon: '🍬', color: '#c23b5a' },
  { name: 'No fast food', icon: '🍔', color: '#c98a1b' },
  { name: 'Alcohol-free', icon: '🍺', color: '#1f6f54' },
  { name: 'Smoke-free', icon: '🚬', color: '#c2552d' },
  { name: 'Less screen time', icon: '📱', color: '#3b6fb6' },
  { name: 'Daily exercise', icon: '🏃', color: '#1f6f54' },
  { name: 'Private goal', icon: '🔒', color: '#7a5bb0' }
];

const ALL_ICONS = [
  '🍺', '🍷', '🍸', '☕', '🥤', '🍵', '🚬', '💨', '📱', '💻', '🎮', '📺', '🎰', '🛍️', '💸', '💊',
  '🍔', '🍕', '🍟', '🍩', '🍬', '🍰', '🍫', '🥓', '🏃', '🏋️', '🧘', '🚴', '🏊', '🚶', '⚽', '🥊',
  '💧', '🥗', '⚡', '🔥', '🏆', '💎', '🌟', '🚀', '🎯', '🧠', '🌙', '📚', '💰', '🌱', '🔒', '🔑',
  '🛡️', '🕶️', '🤫', '💼'
];

const EMOJI_KEYWORDS = {
  '🍺': ['beer', 'alcohol', 'drinks', 'sobriety'],
  '🍷': ['wine', 'alcohol'],
  '☕': ['coffee', 'caffeine'],
  '🚬': ['smoking', 'cigarette', 'smoke', 'nicotine'],
  '💨': ['vape', 'ecig', 'smoke'],
  '🍔': ['fastfood', 'burger', 'food', 'junk'],
  '🍕': ['pizza', 'food'],
  '🍬': ['candy', 'sweets', 'sugar'],
  '🍫': ['chocolate', 'sweets', 'sugar'],
  '🎮': ['games', 'gaming', 'console'],
  '📱': ['phone', 'social', 'media', 'screen', 'tiktok'],
  '🛍️': ['shopping', 'spending'],
  '💸': ['money', 'spending', 'finance'],
  '🏃': ['running', 'run', 'sport', 'workout'],
  '🏋️': ['gym', 'weights', 'workout', 'fitness'],
  '🧘': ['meditation', 'yoga', 'stress', 'relax', 'sleep'],
  '💧': ['water', 'hydration', 'health'],
  '⚡': ['energy', 'motivation', 'goal'],
  '🔥': ['fire', 'streak'],
  '🔒': ['lock', 'discreet', 'secret', 'private'],
  '🕶️': ['glasses', 'discreet', 'private']
};

const VALID_VIEWS = new Set(['today', 'week', 'month', 'dates', 'habits', 'summary']);
const savedView = localStorage.getItem('dp_view');
const nowInit = new Date();

const state = {
  view: VALID_VIEWS.has(savedView) ? savedView : 'today',
  cursor: new Date(),
  selectedDate: toIso(nowInit),
  summaryYear: nowInit.getFullYear(),
  summaryMonth: nowInit.getMonth() + 1,
  summaryData: null,
  spaceId: localStorage.getItem('dp_space'),
  spaces: [],
  currentSpace: { id: null, name: '', color: DEFAULT_COLOR, type: 'personal', members: [] },
  items: [],
  dates: [],
  habits: [],
  routines: [],
  memberFilter: 'all',
  activeHabitId: localStorage.getItem('dp_habit') || null,
  dateFilter: 'all',
  searchItems: null,
  itemColor: 'default',
  dateCat: 'birthday',
  habitColor: DEFAULT_COLOR,
  routineColor: DEFAULT_COLOR,
  newSpaceType: 'personal',
  editSpaceType: 'personal',
  newSpaceColor: DEFAULT_COLOR,
  editSpaceColor: DEFAULT_COLOR
};

let sse = null;
let toastTimer = null;
let refreshTimer = null;
let recoverTimer = null;
let loadSeq = 0;

function saveSpaceId() {
  if (state.spaceId) localStorage.setItem('dp_space', state.spaceId);
}

function setView(view) {
  state.view = view;
  localStorage.setItem('dp_view', view);
}

function upsertSpace(space) {
  const idx = state.spaces.findIndex((s) => s.id === space.id);
  const entry = {
    id: space.id,
    name: space.name,
    color: space.color,
    type: space.type || 'personal',
    members: Array.isArray(space.members) ? space.members : []
  };
  if (idx >= 0) state.spaces[idx] = entry;
  else state.spaces.push(entry);
  saveSpaceId();
  renderSpaceSelect();
}

function showToast(msg, type = 'success') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.toggle('toast-error', type === 'error');
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), type === 'error' ? 5000 : 2600);
}

// DIALOGS: one helper pair handles focus and keeps the page behind them inert
let returnFocusTo = null;

function openModal(id, focusId) {
  if (!document.querySelector('.modal-backdrop.open')) returnFocusTo = document.activeElement;
  document.getElementById(id).classList.add('open');
  document.getElementById('appShell').inert = true;
  if (focusId) document.getElementById(focusId).focus();
  else document.querySelector(`#${id} [data-close]`)?.focus();
}

function closeModals() {
  if (!document.querySelector('.modal-backdrop.open')) return;
  document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.remove('open'));
  settleConfirm(false);
  releasePage();
}

function releasePage() {
  document.getElementById('appShell').inert = false;
  if (returnFocusTo && returnFocusTo.isConnected) returnFocusTo.focus();
  returnFocusTo = null;
}

let resolveConfirm = null;

function showConfirm({ title, message = '', confirmText = 'Confirm', danger = true }) {
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMessage').textContent = message;
  const okBtn = document.getElementById('confirmOkBtn');
  okBtn.textContent = confirmText;
  okBtn.className = danger ? 'btn-danger-solid' : 'btn-primary';
  openModal('confirmModal', 'confirmCancelBtn');
  return new Promise((resolve) => { resolveConfirm = resolve; });
}

function answerConfirm(result) {
  document.getElementById('confirmModal').classList.remove('open');
  if (!document.querySelector('.modal-backdrop.open')) releasePage();
  settleConfirm(result);
}

function settleConfirm(result) {
  if (resolveConfirm) resolveConfirm(result);
  resolveConfirm = null;
}

function toIso(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fromIso(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatDateTime(isoStr) {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${yyyy}, ${hh}:${min}`;
}

function toLocalDateTimeInput(dateObj) {
  const d = new Date(dateObj);
  if (Number.isNaN(d.getTime())) return '';
  const tzOffset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tzOffset).toISOString().slice(0, 16);
}

function getWeekDays(date) {
  const mon = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (mon.getDay() + 6) % 7;
  mon.setDate(mon.getDate() - offset);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mon);
    d.setDate(mon.getDate() + i);
    return d;
  });
}

function getMonthGridDays(date) {
  const y = date.getFullYear();
  const m = date.getMonth();
  const first = new Date(y, m, 1);
  const last = new Date(y, m + 1, 0);
  const startOffset = (first.getDay() + 6) % 7;
  const total = Math.ceil((startOffset + last.getDate()) / 7) * 7;
  return Array.from({ length: total }, (_, i) => new Date(y, m, 1 - startOffset + i));
}

function getLast7DaysIso() {
  const out = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    out.push(toIso(d));
  }
  return out;
}

// 29 February is shown on the 28th in years that do not have it
function dayInYear(ev, year) {
  return Math.min(ev.day, new Date(year, ev.month, 0).getDate());
}

function datesForDay(dateObj) {
  const m = dateObj.getMonth() + 1;
  const d = dateObj.getDate();
  const y = dateObj.getFullYear();
  return state.dates
    .filter((ev) => ev.month === m && dayInYear(ev, y) === d && (ev.recurring || ev.year === y))
    .map((ev) => ({
      ...ev,
      age: ev.year && ev.recurring && y >= ev.year ? y - ev.year : null
    }));
}

function computeUpcoming() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const out = [];

  for (const ev of state.dates) {
    let target;
    if (ev.recurring) {
      const y = today.getFullYear();
      target = new Date(y, ev.month - 1, dayInYear(ev, y));
      if (target < today) target = new Date(y + 1, ev.month - 1, dayInYear(ev, y + 1));
    } else {
      target = new Date(ev.year || today.getFullYear(), ev.month - 1, ev.day);
      if (target < today) continue;
    }
    const diff = Math.round((target - today) / 86400000);
    const y = target.getFullYear();
    out.push({
      ...ev,
      daysUntil: diff,
      nextIso: toIso(target),
      age: ev.year && ev.recurring && y >= ev.year ? y - ev.year : null
    });
  }

  return out.sort((a, b) => a.daysUntil - b.daysUntil || a.title.localeCompare(b.title));
}

function countdownText(days) {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `in ${days} days`;
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseQuickInput(raw) {
  const s = raw.trim();
  const m = s.match(/^([01]?\d|2[0-3]):([0-5]\d)\s+(.+)$/);
  if (m) {
    return { time: `${m[1].padStart(2, '0')}:${m[2]}`, title: m[3].trim() };
  }
  return { time: '', title: s };
}

function autoMatchIcon(nameText) {
  if (!nameText) return '⚡';
  const text = nameText.toLowerCase().trim();
  if (/wod[aęy]|water|hydrat/i.test(text)) return '💧';
  if (/alko|piw|wódk|win|drink|trzeźw|beer|wine|sobriety/i.test(text)) return '🍺';
  if (/palen|papieros|fajk|epapier|vape|smok/i.test(text)) return '🚬';
  if (/fast|burger|pizz|frytk|jedzen|food|junk/i.test(text)) return '🍔';
  if (/słod|cukier|czekolad|sweet|candy|sugar/i.test(text)) return '🍬';
  if (/kaw|kofein|coffe|caffeine/i.test(text)) return '☕';
  if (/gier|gry|game|gami|playstation|xbox/i.test(text)) return '🎮';
  if (/social|media|tik|insta|fb|telefo|phone/i.test(text)) return '📱';
  if (/zakup|shop|buy|pieni|wydatk/i.test(text)) return '🛍️';
  if (/cel|dyskret|privat|prywat|osobist|secret/i.test(text)) return '🔒';
  if (/spor|trening|siłown|gym|bieg|run/i.test(text)) return '🏃';
  if (/medyt|sen|stres|mind|relaks|calm/i.test(text)) return '🧘';
  if (/zdrow|clean/i.test(text)) return '💧';
  return '⚡';
}

// API
async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.startsWith('/api/auth/')) {
    showAuthGate();
    throw new Error('Session expired - please sign in again');
  }
  if (!res.ok) throw new Error(data.error || 'Server error');
  return data;
}

let registrationDisabled = false;

function applyRegistrationMode() {
  const regBtn = document.querySelector('#authTabs .mtab[data-auth-tab="register"]');
  const tabsEl = document.getElementById('authTabs');
  if (regBtn) regBtn.hidden = registrationDisabled;
  if (tabsEl) tabsEl.hidden = registrationDisabled;
  if (registrationDisabled) {
    document.getElementById('registerForm').hidden = true;
    document.getElementById('loginForm').hidden = false;
  }
}

function setAuthTab(tab) {
  if (registrationDisabled && tab === 'register') tab = 'login';
  document.querySelectorAll('#authTabs .mtab').forEach((b) => {
    b.classList.toggle('active', b.dataset.authTab === tab);
  });
  document.getElementById('loginForm').hidden = tab !== 'login';
  document.getElementById('registerForm').hidden = tab !== 'register';
  document.getElementById('loginError').hidden = true;
  document.getElementById('registerError').hidden = true;
  document.getElementById(tab === 'login' ? 'loginEmail' : 'regName').focus();
}

function showAuthGate(defaultTab = 'login') {
  closeModals();
  disconnectSSE();
  state.spaceId = null;
  state.activeHabitId = null;
  state.items = [];
  state.dates = [];
  state.habits = [];
  state.routines = [];
  state.spaces = [];
  state.summaryData = null;
  localStorage.removeItem('dp_space');
  localStorage.removeItem('dp_habit');
  document.getElementById('appShell').hidden = true;
  document.getElementById('authGate').hidden = false;
  document.getElementById('loginPassword').value = '';
  document.getElementById('regPassword').value = '';
  const pendingJoin = sessionStorage.getItem('ds_pending_join');
  document.getElementById('authInviteNote').hidden = !pendingJoin;
  applyRegistrationMode();
  setAuthTab(defaultTab);
}

function hideAuthGate() {
  document.getElementById('authGate').hidden = true;
  document.getElementById('appShell').hidden = false;
}

function spaceBase() {
  return `/api/spaces/${encodeURIComponent(state.spaceId)}`;
}

function disconnectSSE() {
  clearTimeout(recoverTimer);
  clearTimeout(refreshTimer);
  if (sse) sse.close();
  sse = null;
  document.getElementById('liveDot').classList.remove('on');
}

function connectSSE() {
  disconnectSSE();
  const dot = document.getElementById('liveDot');
  const stream = new EventSource(`${spaceBase()}/stream`);
  sse = stream;
  stream.addEventListener('connected', () => dot.classList.add('on'));
  stream.addEventListener('update', () => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => loadData(true), 200);
  });
  stream.onerror = () => {
    dot.classList.remove('on');
    // The browser retries dropped connections itself; a refused one needs a closer look
    if (sse === stream && stream.readyState === EventSource.CLOSED) {
      recoverTimer = setTimeout(recoverStream, 3000);
    }
  };
}

async function recoverStream() {
  try {
    const list = await api('/api/spaces');
    if (list.some((s) => s.id === state.spaceId)) {
      connectSSE();
    } else {
      closeModals();
      await bootWorkspace();
      showToast('You no longer have access to that calendar', 'error');
    }
  } catch {
    if (!document.getElementById('appShell').hidden) recoverTimer = setTimeout(recoverStream, 15000);
  }
}

async function switchSpace(code) {
  try {
    const space = await api(`/api/spaces/${encodeURIComponent(code)}`);
    state.spaceId = space.id;
    state.currentSpace = space;
    upsertSpace(space);
    connectSSE();
    await loadData();
    return true;
  } catch (err) {
    showToast(err.message, 'error');
    renderSpaceSelect();
    return false;
  }
}

async function loadData(silent = false) {
  const seq = ++loadSeq;
  const todayIso = toIso(new Date());
  let from, to;
  if (state.view === 'today') {
    from = todayIso;
    to = todayIso;
  } else if (state.view === 'week') {
    const days = getWeekDays(state.cursor);
    from = toIso(days[0]);
    to = toIso(days[6]);
  } else {
    const days = getMonthGridDays(state.cursor);
    from = toIso(days[0]);
    to = toIso(days[days.length - 1]);
  }

  try {
    const requests = [
      api(spaceBase()),
      api(`${spaceBase()}/items?from=${from}&to=${to}`),
      api(`${spaceBase()}/dates`),
      api(`${spaceBase()}/habits`),
      api(`${spaceBase()}/routines?today=${todayIso}`)
    ];
    if (state.view === 'summary') {
      requests.push(api(`${spaceBase()}/summary?year=${state.summaryYear}&today=${todayIso}`));
    }

    const [space, items, dates, habits, routines, summary] = await Promise.all(requests);
    if (seq !== loadSeq) return; // a newer request has replaced this one
    state.currentSpace = space;
    upsertSpace(space);
    state.items = items;
    state.searchItems = null;
    state.dates = dates;
    state.habits = habits;
    state.routines = routines;
    if (summary) state.summaryData = summary;

    if (!state.habits.some((h) => h.id === state.activeHabitId)) {
      state.activeHabitId = state.habits[0]?.id || null;
      if (state.activeHabitId) localStorage.setItem('dp_habit', state.activeHabitId);
    }

    render();
  } catch (err) {
    if (!silent && seq === loadSeq) showToast(err.message, 'error');
  }
}

// RENDER
function renderSpaceSelect() {
  const sel = document.getElementById('spaceSelect');
  sel.innerHTML = state.spaces
    .map((s) => {
      return `<option value="${esc(s.id)}" ${s.id === state.spaceId ? 'selected' : ''}>${esc(s.name)}</option>`;
    })
    .join('');
  document.getElementById('spaceDot').style.background = state.currentSpace.color || DEFAULT_COLOR;
}

function getFilteredItems() {
  if (state.memberFilter === 'all') return state.items;
  return state.items.filter((i) => !i.assignee || i.assignee === state.memberFilter);
}

function renderMemberFilter() {
  const bar = document.getElementById('memberFilterBar');
  if (!bar) return;
  const members = Array.isArray(state.currentSpace.members) ? state.currentSpace.members : [];
  if (!members.length || !['today', 'week', 'month'].includes(state.view)) {
    bar.hidden = true;
    bar.innerHTML = '';
    return;
  }
  if (state.memberFilter !== 'all' && !members.includes(state.memberFilter)) {
    state.memberFilter = 'all';
  }
  bar.hidden = false;
  bar.innerHTML = `
    <button type="button" class="chip ${state.memberFilter === 'all' ? 'active' : ''}" data-mfilter="all">Everyone</button>
    ${members
      .map(
        (m) => `<button type="button" class="chip ${state.memberFilter === m ? 'active' : ''}" data-mfilter="${esc(m)}">${esc(m)}</button>`
      )
      .join('')}
  `;
  bar.querySelectorAll('[data-mfilter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.memberFilter = btn.dataset.mfilter;
      render();
    });
  });
}

function render() {
  const draft = captureDraft();
  renderSpaceSelect();
  renderHeader();
  renderMemberFilter();

  const habitsBadge = document.getElementById('habitsTabCount');
  if (habitsBadge) {
    habitsBadge.textContent = state.habits.length;
    habitsBadge.hidden = state.habits.length === 0;
  }

  const datesBadge = document.getElementById('datesTabCount');
  const soonDates = computeUpcoming().filter((ev) => ev.daysUntil <= 14).length;
  if (datesBadge) {
    datesBadge.textContent = soonDates;
    datesBadge.hidden = soonDates === 0;
  }

  const addBtn = document.getElementById('addBtn');
  addBtn.hidden = state.view === 'summary';
  addBtn.textContent = { dates: 'Add date', habits: 'Add streak' }[state.view] || 'Add task';

  const isCalView = ['today', 'week', 'month'].includes(state.view);
  const activeSection = isCalView ? 'calendar' : state.view;

  document.querySelectorAll('.tab[data-section]').forEach((btn) => {
    const on = btn.dataset.section === activeSection;
    btn.classList.toggle('active', on);
    if (on) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  const modeSwitch = document.getElementById('calModeSwitch');
  if (modeSwitch) {
    modeSwitch.hidden = !isCalView;
    modeSwitch.querySelectorAll('[data-cal-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.calMode === state.view);
    });
  }

  document.querySelectorAll('.view').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `view-${state.view}`);
  });

  if (state.view === 'today') renderToday();
  else if (state.view === 'week') renderWeek();
  else if (state.view === 'month') renderMonth();
  else if (state.view === 'dates') renderDates();
  else if (state.view === 'habits') renderHabits();
  else renderSummary();
  restoreDraft(draft);
}

// Live updates redraw the page; text being typed into a quick-add field must survive that
function captureDraft() {
  const el = document.activeElement;
  return el && el.dataset && el.dataset.quick ? { key: el.dataset.quick, value: el.value } : null;
}

function restoreDraft(draft) {
  if (!draft) return;
  const el = document.querySelector(`[data-quick="${draft.key}"]`);
  if (!el) return;
  el.value = draft.value;
  el.focus({ preventScroll: true });
}

function renderHeader() {
  const now = new Date();
  const c = state.cursor;
  let title = '';
  let sub = '';

  if (state.view === 'today') {
    title = `${DAYS_FULL[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}`;
  } else if (state.view === 'week') {
    const days = getWeekDays(c);
    const [a, b] = [days[0], days[6]];
    const sameYear = a.getFullYear() === b.getFullYear();
    const sameMonth = sameYear && a.getMonth() === b.getMonth();
    const start = `${a.getDate()}${sameMonth ? '' : ` ${MONTHS_SHORT[a.getMonth()]}`}${sameYear ? '' : ` ${a.getFullYear()}`}`;
    title = `${start} - ${b.getDate()} ${sameMonth ? MONTHS[b.getMonth()] : MONTHS_SHORT[b.getMonth()]} ${b.getFullYear()}`;
  } else if (state.view === 'month') {
    title = `${MONTHS[c.getMonth()]} ${c.getFullYear()}`;
  } else if (state.view === 'summary') {
    title = String(state.summaryYear);
  } else {
    title = state.view === 'dates' ? 'Important dates' : 'Streaks';
    sub = state.view === 'dates' ? 'Sorted by what comes next' : '';
  }

  document.getElementById('pageTitle').textContent = title;
  document.getElementById('pageSubtitle').textContent = sub;
  document.getElementById('calSubbar').hidden = !['week', 'month', 'summary'].includes(state.view);
  document.getElementById('todayBtn').textContent =
    { week: 'This week', month: 'This month', summary: 'This year' }[state.view] || 'Today';
}

function renderRoutinesInto(containerEl, todayIso) {
  const last7 = getLast7DaysIso();

  if (!state.routines.length) {
    containerEl.innerHTML = '<p class="empty-line">Things you want to do every day go here.</p>';
    return;
  }

  containerEl.innerHTML = state.routines
    .map((r) => {
      const logSet = new Set(r.logs || []);
      const week = last7.map((iso) => `<i class="${logSet.has(iso) ? 'on' : ''}" title="${iso}"></i>`).join('');
      return `
        <div class="routine-row" style="--rc:${esc(r.color || DEFAULT_COLOR)}">
          <button type="button" class="check ${r.doneToday ? 'on' : ''}" data-toggle-routine="${r.id}" aria-pressed="${r.doneToday}" aria-label="Done today: ${esc(r.title)}">${CHECK_ICON}</button>
          <button type="button" class="routine-main" data-edit-routine="${r.id}">${esc(r.icon)} ${esc(r.title)}</button>
          <span class="routine-days" aria-hidden="true">${week}</span>
          <span class="routine-streak">${plural(r.streak, 'day')}</span>
        </div>
      `;
    })
    .join('');

  containerEl.querySelectorAll('[data-toggle-routine]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true; // a second click would undo the first
      try {
        const id = Number(btn.dataset.toggleRoutine);
        await api(`${spaceBase()}/routines/${id}/toggle`, {
          method: 'POST',
          body: JSON.stringify({ date: todayIso, today: todayIso })
        });
        await loadData(true);
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  });

  containerEl.querySelectorAll('[data-edit-routine]').forEach((el) => {
    el.addEventListener('click', () => {
      const r = state.routines.find((x) => x.id === Number(el.dataset.editRoutine));
      if (r) openRoutineModal(r);
    });
  });
}

// TODAY DASHBOARD
function renderDemoBanner() {
  const el = document.getElementById('demoBanner');
  const isOwner = state.currentSpace && state.currentSpace.role === 'owner';
  if (!isOwner) {
    el.hidden = true;
    return;
  }
  const hasDemo = Boolean(state.currentSpace.hasDemoData);
  const isEmpty =
    state.items.length === 0 &&
    state.routines.length === 0 &&
    state.dates.length === 0 &&
    state.habits.length === 0;

  el.hidden = !hasDemo && !isEmpty;
  if (el.hidden) return;
  el.innerHTML = hasDemo
    ? '<span>This calendar contains sample data.</span><button type="button" class="link-btn">Remove sample data</button>'
    : '<span>This calendar is empty.</span><button type="button" class="link-btn">Load sample data</button>';
  el.querySelector('button').addEventListener('click', hasDemo ? clearDemoDataUI : seedDemoDataUI);
}

async function seedDemoDataUI() {
  try {
    await api(`${spaceBase()}/demo`, { method: 'POST' });
    await loadData();
    showToast('Sample data loaded');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function clearDemoDataUI() {
  const ok = await showConfirm({
    title: 'Remove sample data?',
    message: 'Sample tasks, routines, dates and streaks will be removed. Anything you added or edited stays.',
    confirmText: 'Remove'
  });
  if (!ok) return;
  try {
    await api(`${spaceBase()}/demo`, { method: 'DELETE' });
    await loadData();
    showToast('Sample data removed');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderToday() {
  renderDemoBanner();
  const now = new Date();
  const todayIso = toIso(now);

  const todayItems = getFilteredItems().filter((i) => i.date === todayIso);
  const doneItems = todayItems.filter((i) => i.done).length;
  const doneRoutines = state.routines.filter((r) => r.doneToday).length;
  document.getElementById('todayTally').textContent = todayItems.length ? `${doneItems} of ${todayItems.length} done` : '';
  const planBar = document.getElementById('todayProgress');
  planBar.hidden = !todayItems.length;
  planBar.firstElementChild.style.width = todayItems.length ? `${(doneItems / todayItems.length) * 100}%` : '0';
  document.getElementById('routineTally').textContent = state.routines.length ? `${doneRoutines} of ${state.routines.length} done` : '';

  const streaksEl = document.getElementById('todayStreaks');
  document.getElementById('todayStreaksCard').hidden = !state.habits.length;
  streaksEl.innerHTML = state.habits
    .slice(0, 4)
    .map((h) => `
      <button type="button" class="streak-row" data-dash-habit="${esc(h.id)}">
        <span>${esc(h.icon || '⚡')}</span>
        <span>${esc(h.name)}</span>
        <span>${plural(daysSince(h.startDate), 'day')}</span>
      </button>
    `)
    .join('');
  streaksEl.querySelectorAll('[data-dash-habit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setActiveHabit(btn.dataset.dashHabit);
      setView('habits');
      render();
    });
  });

  const todayDates = datesForDay(now);
  document.getElementById('todayDatesList').innerHTML = todayDates.map(renderDatePill).join('');

  const itemsEl = document.getElementById('todayItemsList');
  itemsEl.innerHTML = todayItems.length
    ? todayItems.map(renderItemRow).join('')
    : '<p class="empty-line">Nothing planned for today.</p>';
  bindItemEvents(document.getElementById('view-today'));

  renderRoutinesInto(document.getElementById('routinesList'), todayIso);

  const soon = computeUpcoming().filter((ev) => ev.daysUntil <= 14).slice(0, 4);
  const upCard = document.getElementById('todayUpcomingCard');
  const upEl = document.getElementById('todayUpcomingList');
  if (!soon.length) {
    upCard.hidden = true;
    upEl.innerHTML = '';
  } else {
    upCard.hidden = false;
    upEl.innerHTML = soon
      .map((ev) => {
        return renderDateRow(ev, `${ev.day} ${MONTHS[ev.month - 1]}`, `data-up-date-id="${ev.id}"`);
      })
      .join('');

    upEl.querySelectorAll('[data-up-date-id]').forEach((row) => {
      row.addEventListener('click', () => {
        const ev = state.dates.find((d) => d.id === Number(row.dataset.upDateId));
        if (ev) openDateModal(ev);
      });
    });
  }
}

function daysSince(iso) {
  return Math.floor(Math.max(0, Date.now() - new Date(iso).getTime()) / 86400000);
}

function setActiveHabit(id) {
  state.activeHabitId = id;
  localStorage.setItem('dp_habit', id);
}

function renderDatePill(ev) {
  return `
    <button type="button" class="date-pill" data-date-id="${ev.id}">
      <span>${CAT_EMOJI[ev.category] || '⭐'}</span>
      <span>${esc(ev.title)}</span>
      ${ev.age ? `<span>${ev.age}</span>` : ''}
    </button>
  `;
}

function renderDateRow(ev, sub, attrs, withCountdown = true) {
  return `
    <button type="button" class="line-row" ${attrs}>
      <span class="line-ico">${CAT_EMOJI[ev.category] || '⭐'}</span>
      <span class="line-main">
        <span class="line-title">${esc(ev.title)}${ev.age ? ` (${ev.age})` : ''}</span>
        <span class="line-sub">${esc(sub)}</span>
      </span>
      ${withCountdown ? `<span class="countdown ${ev.daysUntil <= 7 ? 'soon' : ''}">${countdownText(ev.daysUntil)}</span>` : ''}
    </button>
  `;
}

function renderItemRow(item) {
  const repeats = item.repeat && item.repeat !== 'none';
  const tags = [item.assignee, repeats ? REPEAT_LABELS[item.repeat] : ''].filter(Boolean).join(', ');
  return `
    <div class="item-row ${item.done ? 'done' : ''}" draggable="${!repeats}" data-item-id="${item.id}" data-item-date="${esc(item.date)}" data-color="${esc(item.color || 'default')}">
      <span class="item-time">${esc(item.time)}</span>
      <button type="button" class="check ${item.done ? 'on' : ''}" data-toggle="${item.id}" data-occ-date="${esc(item.date)}" aria-pressed="${item.done}" aria-label="Done: ${esc(item.title)}">${CHECK_ICON}</button>
      <div class="item-content" role="button" tabindex="0">
        <span class="item-title"><i class="item-swatch"></i>${esc(item.title)}</span>
        ${tags ? `<span class="item-tags">${esc(tags)}</span>` : ''}
        ${item.notes ? `<span class="item-note">${esc(item.notes)}</span>` : ''}
      </div>
    </div>
  `;
}

function bindItemEvents(container) {
  container.querySelectorAll('[data-toggle]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = Number(btn.dataset.toggle);
      const occDate = btn.dataset.occDate;
      const item = state.items.find((i) => i.id === id && i.date === occDate);
      if (!item) return;
      item.done = !item.done;
      render();
      try {
        await api(`${spaceBase()}/items/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            done: item.done,
            occurrenceDate: item.repeat && item.repeat !== 'none' ? occDate : undefined
          })
        });
      } catch (err) {
        item.done = !item.done;
        render();
        showToast(err.message, 'error');
      }
    });
  });

  container.querySelectorAll('[data-item-id]').forEach((row) => {
    row.addEventListener('click', () => {
      const id = Number(row.dataset.itemId);
      const occDate = row.dataset.itemDate;
      const item = state.items.find((i) => i.id === id && i.date === occDate) || state.items.find((i) => i.id === id);
      if (item) openItemModal(item);
    });
    row.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', row.dataset.itemId);
    });
  });

  container.querySelectorAll('[data-date-id]').forEach((pill) => {
    pill.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = Number(pill.dataset.dateId);
      const ev = state.dates.find((d) => d.id === id);
      if (ev) openDateModal(ev);
    });
  });
}

async function quickAdd(form, date) {
  const input = form.querySelector('input');
  const parsed = parseQuickInput(input.value);
  if (!parsed.title) return;
  const typed = input.value;
  input.value = '';
  try {
    await api(`${spaceBase()}/items`, {
      method: 'POST',
      body: JSON.stringify({
        ...parsed,
        date,
        assignee: state.memberFilter !== 'all' ? state.memberFilter : ''
      })
    });
    await loadData();
  } catch (err) {
    if (input.isConnected && !input.value) input.value = typed;
    showToast(err.message, 'error');
  }
}

function renderWeek() {
  const days = getWeekDays(state.cursor);
  const todayIso = toIso(new Date());

  const weekIsos = days.map(toIso);
  if (!weekIsos.includes(state.selectedDate)) {
    state.selectedDate = weekIsos.includes(todayIso) ? todayIso : weekIsos[0];
  }

  const strip = document.getElementById('mobileDayStrip');
  strip.innerHTML = days
    .map((d) => {
      const iso = toIso(d);
      return `
        <button class="strip-day ${iso === state.selectedDate ? 'active' : ''} ${iso === todayIso ? 'today' : ''}" data-select-day="${iso}">
          <span>${DAYS_SHORT[d.getDay()]}</span>
          <strong>${d.getDate()}</strong>
        </button>
      `;
    })
    .join('');

  strip.querySelectorAll('[data-select-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedDate = btn.dataset.selectDay;
      renderWeek();
    });
  });

  const grid = document.getElementById('weekGrid');
  grid.innerHTML = days
    .map((d) => {
      const iso = toIso(d);
      const isToday = iso === todayIso;
      const dayItems = getFilteredItems().filter((i) => i.date === iso);
      const dayDates = datesForDay(d);

      return `
        <div class="day-col ${isToday ? 'today' : ''} ${d.getDay() === 0 ? 'sunday' : ''} ${iso !== state.selectedDate ? 'mobile-hidden' : ''}" data-col-date="${iso}">
          <div class="day-col-head">
            <span><span class="day-num">${d.getDate()}</span><span class="day-name">${DAYS_SHORT[d.getDay()]}</span></span>
            <button type="button" class="icon-btn col-add-btn" data-add-for="${iso}" aria-label="Add task on ${d.getDate()} ${MONTHS[d.getMonth()]}"><svg class="ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12"/></svg></button>
          </div>
          <div class="day-col-body">
            ${dayDates.map(renderDatePill).join('')}
            ${dayItems.map(renderItemRow).join('')}
          </div>
          <form data-quick-date="${iso}">
            <input class="week-quick" data-quick="${iso}" placeholder="Add task" aria-label="Quick add on ${d.getDate()} ${MONTHS[d.getMonth()]}" maxlength="200" autocomplete="off">
          </form>
        </div>
      `;
    })
    .join('');

  bindItemEvents(grid);

  grid.querySelectorAll('[data-add-for]').forEach((btn) => {
    btn.addEventListener('click', () => openItemModal(null, btn.dataset.addFor));
  });

  grid.querySelectorAll('[data-quick-date]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      quickAdd(form, form.dataset.quickDate);
    });
  });

  grid.querySelectorAll('.day-col').forEach((col) => {
    col.addEventListener('dragover', (e) => {
      e.preventDefault();
      col.classList.add('drag-over');
    });
    col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
    col.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      const id = Number(e.dataTransfer.getData('text/plain'));
      const targetDate = col.dataset.colDate;
      const item = state.items.find((i) => i.id === id);
      if (!item || item.date === targetDate || (item.repeat && item.repeat !== 'none')) return;
      const previousDate = item.date;
      item.date = targetDate;
      sortItems();
      renderWeek();
      try {
        await api(`${spaceBase()}/items/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ date: targetDate })
        });
      } catch (err) {
        item.date = previousDate;
        sortItems();
        render();
        showToast(err.message, 'error');
      }
    });
  });
}

function renderMonth() {
  const days = getMonthGridDays(state.cursor);
  const todayIso = toIso(new Date());
  const curMonth = state.cursor.getMonth();

  const grid = document.getElementById('monthGrid');
  grid.innerHTML = days
    .map((d) => {
      const iso = toIso(d);
      const dayItems = getFilteredItems().filter((i) => i.date === iso);
      const dayDates = datesForDay(d);

      const classes = [
        'month-cell',
        d.getMonth() !== curMonth && 'other-month',
        d.getDay() === 0 && 'sunday',
        iso === todayIso && 'today',
        iso === state.selectedDate && 'selected'
      ].filter(Boolean).join(' ');
      const label = `${d.getDate()} ${MONTHS[d.getMonth()]}, ${plural(dayItems.length, 'task')}`;
      return `
        <button type="button" class="${classes}" data-month-day="${iso}" aria-label="${label}" aria-pressed="${iso === state.selectedDate}">
          <span class="month-cell-top">
            <span class="month-day-num">${d.getDate()}</span>
            <span>${dayDates.map((ev) => CAT_EMOJI[ev.category] || '⭐').join('')}</span>
          </span>
          ${dayItems
            .slice(0, 3)
            .map((i) => `<span class="month-item item-row ${i.done ? 'done' : ''}" data-color="${esc(i.color)}">${esc(i.title)}</span>`)
            .join('')}
          ${dayItems.length > 3 ? `<span class="month-more">${dayItems.length - 3} more</span>` : ''}
        </button>
      `;
    })
    .join('');

  grid.querySelectorAll('[data-month-day]').forEach((cell) => {
    cell.addEventListener('click', () => {
      state.selectedDate = cell.dataset.monthDay;
      renderMonth();
      document.querySelector('.month-cell.selected')?.focus({ preventScroll: true });
    });
  });

  renderDayPanel();
}

function renderDayPanel() {
  const panel = document.getElementById('dayPanel');
  const d = fromIso(state.selectedDate);
  const dayItems = getFilteredItems().filter((i) => i.date === state.selectedDate);
  const dayDates = datesForDay(d);
  const label = `${DAYS_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;

  panel.innerHTML = `
    <div class="panel-head">
      <h2>${label}</h2>
      <button type="button" class="link-btn" id="panelAddDate">Add date</button>
    </div>
    <div class="stack">${dayDates.map(renderDatePill).join('')}</div>
    <div class="item-list">
      ${dayItems.length ? dayItems.map(renderItemRow).join('') : '<p class="empty-line">No tasks on this day.</p>'}
    </div>
    <form class="quick-add" id="panelQuickAdd">
      <input class="input" data-quick="panel" placeholder="Add a task" aria-label="Add a task on this day" maxlength="200" autocomplete="off">
    </form>
  `;

  bindItemEvents(panel);

  document.getElementById('panelAddDate').addEventListener('click', () => {
    openDateModal(null, d);
  });

  document.getElementById('panelQuickAdd').addEventListener('submit', (e) => {
    e.preventDefault();
    quickAdd(e.target, state.selectedDate);
  });
}

function renderDates() {
  const list = document.getElementById('datesList');
  const inFilter = (ev) => state.dateFilter === 'all' || ev.category === state.dateFilter;
  const upcoming = computeUpcoming().filter(inFilter);
  const upcomingIds = new Set(upcoming.map((ev) => ev.id));
  const past = state.dates
    .filter((ev) => inFilter(ev) && !upcomingIds.has(ev.id))
    .sort((a, b) => b.year - a.year || b.month - a.month || b.day - a.day);

  document.querySelectorAll('#dateFilters .chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cat === state.dateFilter);
  });

  if (!upcoming.length && !past.length) {
    list.innerHTML = '<p class="empty-line">No dates here yet.</p>';
    return;
  }

  const row = (ev, withCountdown) => {
    const when = `${ev.day} ${MONTHS[ev.month - 1]}${ev.year ? ` ${ev.year}` : ''}`;
    return renderDateRow(ev, ev.notes ? `${when}, ${ev.notes}` : when, `data-edit-date="${ev.id}"`, withCountdown);
  };
  list.innerHTML =
    upcoming.map((ev) => row(ev, true)).join('') +
    (past.length ? `<h2 class="list-heading">Past</h2>${past.map((ev) => row(ev, false)).join('')}` : '');

  list.querySelectorAll('[data-edit-date]').forEach((row) => {
    row.addEventListener('click', () => {
      const ev = state.dates.find((d) => d.id === Number(row.dataset.editDate));
      if (ev) openDateModal(ev);
    });
  });
}

// STREAKS
function getActiveHabit() {
  if (!state.habits.length) return null;
  return state.habits.find((h) => h.id === state.activeHabitId) || state.habits[0];
}

function renderHabits() {
  const nav = document.getElementById('habitsNav');
  const empty = document.getElementById('habitsEmpty');
  const board = document.getElementById('habitsBoard');

  const active = getActiveHabit();
  if (active) {
    state.activeHabitId = active.id;
    document.getElementById('view-habits').style.setProperty('--habit-accent', active.color || DEFAULT_COLOR);
  }

  nav.innerHTML = state.habits
    .map(
      (h) => `
      <button type="button" class="chip ${h.id === state.activeHabitId ? 'active' : ''}" data-habit-id="${esc(h.id)}">
        <span>${esc(h.icon || '⚡')}</span>
        <span>${esc(h.name)}</span>
      </button>
    `
    )
    .join('');

  nav.querySelectorAll('[data-habit-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setActiveHabit(btn.dataset.habitId);
      renderHabits();
    });
  });

  if (!active) {
    empty.hidden = false;
    board.hidden = true;
    return;
  }

  empty.hidden = true;
  board.hidden = false;

  const badgesEl = document.getElementById('badgesContainer');
  if (!badgesEl.children.length) {
    badgesEl.innerHTML = HABIT_ACHIEVEMENTS.map(
      (b) => `
      <div class="badge-item" id="badge-${b.id}" title="Required: ${b.reqDays} days">
        <span class="badge-icon">${b.icon}</span>
        <span class="badge-label">${b.label}</span>
      </div>
    `
    ).join('');
  }

  updateHabitCounter();
}

function updateHabitCounter() {
  const active = getActiveHabit();
  if (!active) return;

  document.getElementById('habitIcon').textContent = active.icon || '⚡';
  document.getElementById('habitTitle').textContent = active.name;
  document.getElementById('habitStartDisplay').textContent = formatDateTime(active.startDate);
  document.getElementById('habitResetsCount').textContent = Array.isArray(active.resetHistory)
    ? active.resetHistory.length
    : 0;

  const diffMs = Math.max(0, Date.now() - new Date(active.startDate).getTime());
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  document.getElementById('habitDays').textContent = days;
  document.getElementById('habitDaysLabel').textContent = days === 1 ? 'day' : 'days';
  document.getElementById('habitTimeStr').textContent =
    `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;

  let unlocked = 0;
  let nextBadge = null;
  for (const b of HABIT_ACHIEVEMENTS) {
    const el = document.getElementById(`badge-${b.id}`);
    if (days >= b.reqDays) {
      unlocked++;
      if (el) el.classList.add('unlocked');
    } else {
      if (el) el.classList.remove('unlocked');
      if (!nextBadge) nextBadge = b;
    }
  }

  document.getElementById('achievementsProgress').textContent = `${unlocked} of ${HABIT_ACHIEVEMENTS.length}`;

  let pct = 100;
  if (nextBadge) {
    const reqMs = nextBadge.reqDays * 86400000;
    pct = Math.min(100, Math.floor((diffMs / reqMs) * 100));
    document.getElementById('nextBadgeLabel').textContent = nextBadge.label;
  } else {
    document.getElementById('nextBadgeLabel').textContent = 'all reached';
  }

  document.getElementById('milestonePercent').textContent = `${pct}%`;
  document.getElementById('milestoneProgressBar').style.width = `${pct}%`;

  const circumference = 603.19;
  document.getElementById('ringProgress').style.strokeDashoffset = circumference - (pct / 100) * circumference;

  const isMilestoneDay = days > 0 && HABIT_ACHIEVEMENTS.some((b) => b.reqDays === days);
  document.getElementById('milestoneBanner').hidden = !isMilestoneDay;
}

// SUMMARY VIEW (MONTHS & YEAR)
function renderSummary() {
  const data = state.summaryData;
  if (!data) {
    document.getElementById('summaryYearKpis').innerHTML = '<p class="empty-line">Loading…</p>';
    return;
  }

  const { totals, months } = data;
  const yearPct = totals.tasksTotal ? Math.round((totals.tasksDone / totals.tasksTotal) * 100) : 0;

  document.getElementById('summaryYearKpis').innerHTML = `
    <div class="kpi">
      <strong>${totals.tasksDone} of ${totals.tasksTotal}</strong>
      <span>tasks done (${yearPct}%)</span>
      <div class="bar"><div class="bar-fill" style="width:${yearPct}%"></div></div>
    </div>
    <div class="kpi"><strong>${totals.routineCheckins}</strong><span>routine check-ins</span></div>
    <div class="kpi"><strong>${totals.activeDays}</strong><span>active days</span></div>
    <div class="kpi"><strong>${totals.tasksPlanned}</strong><span>tasks still ahead</span></div>
  `;

  // 12-Month Bar Chart
  const maxVal = Math.max(
    4,
    ...months.map((m) => Math.max(m.tasksDone, m.routineCheckins))
  );

  const chartEl = document.getElementById('summaryYearChart');
  chartEl.innerHTML = months
    .map((m) => {
      const height = (n) => (n ? Math.max(2, Math.round((n / maxVal) * 100)) : 0);
      return `
        <button type="button" class="chart-col ${m.month === state.summaryMonth ? 'selected' : ''}" data-pick-month="${m.month}" title="${MONTHS[m.month - 1]}: ${m.tasksDone} tasks, ${m.routineCheckins} routines" aria-label="${MONTHS[m.month - 1]}: ${m.tasksDone} tasks, ${m.routineCheckins} routines">
          <span class="chart-bars">
            <span class="chart-bar tasks" style="height:${height(m.tasksDone)}%"></span>
            <span class="chart-bar routines" style="height:${height(m.routineCheckins)}%"></span>
          </span>
          <span class="chart-lbl">${MONTHS_SHORT[m.month - 1]}</span>
        </button>
      `;
    })
    .join('');

  chartEl.querySelectorAll('[data-pick-month]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.summaryMonth = Number(btn.dataset.pickMonth);
      renderSummary();
    });
  });

  // Month table
  const monthsGrid = document.getElementById('summaryMonthsGrid');
  monthsGrid.innerHTML = months
    .map((m) => {
      const pct = m.tasksTotal ? Math.round((m.tasksDone / m.tasksTotal) * 100) : 0;
      return `
        <button type="button" class="month-row ${m.month === state.summaryMonth ? 'selected' : ''} ${m.tasksTotal || m.activeDays ? '' : 'quiet'}" data-card-month="${m.month}">
          <span>${MONTHS[m.month - 1]}</span>
          <span class="bar"><span class="bar-fill" style="display:block;width:${pct}%"></span></span>
          <span>${m.tasksTotal ? `${m.tasksDone} of ${m.tasksTotal}` : '-'}</span>
          <span>${plural(m.activeDays, 'day')}</span>
        </button>
      `;
    })
    .join('');

  monthsGrid.querySelectorAll('[data-card-month]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.summaryMonth = Number(btn.dataset.cardMonth);
      renderSummary();
    });
  });

  renderSummaryMonthDetail(data);
}

function renderSummaryMonthDetail(data) {
  const { year, routines, dayActivity } = data;
  const m = state.summaryMonth;
  const daysInMonth = new Date(year, m, 0).getDate();
  const firstDowOffset = (new Date(year, m - 1, 1).getDay() + 6) % 7;

  const cells = [];
  for (let i = 0; i < firstDowOffset; i++) {
    cells.push('<div class="heat-cell empty"></div>');
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const act = dayActivity[iso] || { tasksDone: 0, routinesDone: 0 };
    const score = act.tasksDone + act.routinesDone;
    const lvl = score === 0 ? '' : score === 1 ? 'lvl-1' : score <= 3 ? 'lvl-2' : 'lvl-3';
    cells.push(
      `<div class="heat-cell ${lvl}" title="${iso}: ${act.tasksDone} tasks, ${act.routinesDone} routines">${d}</div>`
    );
  }

  const now = new Date();
  const elapsedDays =
    year < now.getFullYear() || (year === now.getFullYear() && m < now.getMonth() + 1)
      ? daysInMonth
      : year === now.getFullYear() && m === now.getMonth() + 1
      ? now.getDate()
      : daysInMonth;

  const routineHtml = routines.length
    ? routines
        .map((r) => {
          const count = r.byMonth[m - 1] || 0;
          const pct = Math.min(100, Math.round((count / Math.max(1, elapsedDays)) * 100));
          return `
            <div class="detail-routine">
              <div><span>${esc(r.icon)} ${esc(r.title)}</span><span>${count} of ${elapsedDays} days</span></div>
              <div class="bar"><div class="bar-fill" style="width:${pct}%;background:${esc(r.color || DEFAULT_COLOR)}"></div></div>
            </div>
          `;
        })
        .join('')
    : '<p class="hint">No routines yet.</p>';

  const monthDates = state.dates
    .filter((ev) => ev.month === m && (ev.recurring || ev.year === year))
    .sort((a, b) => a.day - b.day);

  const datesHtml = monthDates.length
    ? monthDates.map((ev) => renderDateRow(ev, `${ev.day} ${MONTHS[m - 1]}`, `data-detail-date="${ev.id}"`, false)).join('')
    : '<p class="hint">No important dates this month.</p>';

  const detailEl = document.getElementById('summaryMonthDetail');
  detailEl.innerHTML = `
    <div class="panel-head">
      <h2>${MONTHS[m - 1]}</h2>
      <button type="button" class="link-btn" id="openInMonthViewBtn">Open month</button>
    </div>
    <div class="detail-section">
      <div class="heat-week"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
      <div class="heat-grid">${cells.join('')}</div>
    </div>
    <div class="detail-section"><h3>Routines</h3>${routineHtml}</div>
    <div class="detail-section"><h3>Important dates</h3><div class="line-list">${datesHtml}</div></div>
  `;

  document.getElementById('openInMonthViewBtn').addEventListener('click', () => {
    state.cursor = new Date(year, m - 1, 1);
    state.selectedDate = `${year}-${String(m).padStart(2, '0')}-01`;
    setView('month');
    loadData();
  });

  detailEl.querySelectorAll('[data-detail-date]').forEach((row) => {
    row.addEventListener('click', () => {
      const ev = state.dates.find((d) => d.id === Number(row.dataset.detailDate));
      if (ev) openDateModal(ev);
    });
  });
}

async function downloadCertificate() {
  const active = getActiveHabit();
  if (!active) return;
  const days = daysSince(active.startDate);
  const color = active.color || DEFAULT_COLOR;
  const font = (weight, size) => `${weight} ${size}px "Schibsted Grotesk", "Segoe UI", sans-serif`;

  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 760;
  const ctx = canvas.getContext('2d');
  const line = (text, y, weight, size, fill) => {
    ctx.font = font(weight, size);
    ctx.fillStyle = fill;
    ctx.fillText(text, 80, y, 1040);
  };

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1200, 760);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1200, 24);
  line(`${active.icon || ''} ${active.name}`.trim(), 140, 700, 48, '#17201b');
  line(String(days), 470, 800, 320, color);
  line(days === 1 ? 'day in a row' : 'days in a row', 550, 700, 48, '#17201b');
  line(`Since ${formatDateTime(active.startDate)}`, 680, 400, 26, '#55625a');
  ctx.textAlign = 'right';
  ctx.fillText('daySchedule', 1120, 680);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  downloadBlob(blob, `${active.name.replace(/[^\p{L}\p{N}]+/gu, '_') || 'streak'}_${days}_days.png`);
}

function downloadBlob(blob, filename) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

function sortItems() {
  state.items.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.done !== b.done) return a.done ? 1 : -1;
    if ((a.time === '') !== (b.time === '')) return a.time === '' ? 1 : -1;
    if (a.time !== b.time) return a.time.localeCompare(b.time);
    return a.id - b.id;
  });
}

// MODALS
function openItemModal(item = null, initialDate = null) {
  document.getElementById('itemModalTitle').textContent = item ? 'Edit task' : 'New task';
  document.getElementById('itemId').value = item ? item.id : '';
  document.getElementById('itemTitle').value = item ? item.title : '';
  document.getElementById('itemDate').value = item
    ? item.baseDate || item.date
    : initialDate || (state.view === 'today' ? toIso(new Date()) : state.selectedDate);
  document.getElementById('itemTime').value = item ? item.time : '';
  document.getElementById('itemRepeat').value = item ? item.repeat || 'none' : 'none';
  document.getElementById('itemNotes').value = item ? item.notes || '' : '';

  const assigneeEl = document.getElementById('itemAssignee');
  const members = [...(state.currentSpace.members || [])];
  // Someone taken off the list keeps the tasks already assigned to them
  if (item && item.assignee && !members.includes(item.assignee)) members.push(item.assignee);
  document.getElementById('itemAssigneeWrap').hidden = !members.length;
  if (members.length > 0) {
    const currentAssignee = item ? item.assignee || '' : (state.memberFilter !== 'all' ? state.memberFilter : '');
    assigneeEl.innerHTML =
      `<option value="">Everyone</option>` +
      members
        .map((m) => `<option value="${esc(m)}" ${m === currentAssignee ? 'selected' : ''}>${esc(m)}</option>`)
        .join('');
  } else {
    assigneeEl.innerHTML = '';
  }

  setItemColor(item ? item.color : 'default');
  document.getElementById('deleteItemBtn').hidden = !item;
  openModal('itemModal', 'itemTitle');
}

function setItemColor(color) {
  state.itemColor = color || 'default';
  document.querySelectorAll('#itemColorPicker .color-dot').forEach((dot) => {
    dot.classList.toggle('active', dot.dataset.color === state.itemColor);
  });
}

function openRoutineModal(routine = null) {
  document.getElementById('routineModalTitle').textContent = routine ? 'Edit routine' : 'New routine';
  document.getElementById('routineId').value = routine ? routine.id : '';
  document.getElementById('routineTitle').value = routine ? routine.title : '';
  document.getElementById('routineIcon').value = routine ? routine.icon || '💧' : '💧';
  setRoutineColor(routine ? routine.color || DEFAULT_COLOR : DEFAULT_COLOR);
  document.getElementById('deleteRoutineBtn').hidden = !routine;

  const chips = document.getElementById('routineSuggestChips');
  if (!chips.children.length) {
    chips.innerHTML = ROUTINE_ICONS.map(
      (ic) => `<button type="button" class="icon-option" data-r-icon="${ic}">${ic}</button>`
    ).join('');
    chips.querySelectorAll('[data-r-icon]').forEach((b) => {
      b.addEventListener('click', () => {
        document.getElementById('routineIcon').value = b.dataset.rIcon;
      });
    });
  }

  openModal('routineModal', 'routineTitle');
}

function setRoutineColor(hex) {
  state.routineColor = hex || DEFAULT_COLOR;
  document.querySelectorAll('#routineColorPicker .color-dot').forEach((d) => {
    d.classList.toggle('active', d.dataset.hex === state.routineColor);
  });
}

function openDateModal(ev = null, refDate = null) {
  const d = refDate || new Date();
  document.getElementById('dateModalTitle').textContent = ev ? 'Edit date' : 'New date';
  document.getElementById('dateId').value = ev ? ev.id : '';
  document.getElementById('dateTitle').value = ev ? ev.title : '';
  document.getElementById('dateDay').value = ev ? ev.day : d.getDate();
  document.getElementById('dateMonth').value = ev ? ev.month : d.getMonth() + 1;
  document.getElementById('dateYear').value = ev && ev.year ? ev.year : '';
  document.getElementById('dateNotes').value = ev ? ev.notes || '' : '';
  document.getElementById('dateRecurring').checked = ev ? ev.recurring : true;
  syncDateYear();
  setDateCat(ev ? ev.category : 'birthday');
  document.getElementById('deleteDateBtn').hidden = !ev;
  openModal('dateModal', 'dateTitle');
}

// A date that happens once needs a year, a yearly one does not
function syncDateYear() {
  const yearEl = document.getElementById('dateYear');
  yearEl.required = !document.getElementById('dateRecurring').checked;
  yearEl.placeholder = yearEl.required ? 'Required' : 'Optional';
}

function setDateCat(cat) {
  state.dateCat = cat || 'birthday';
  document.querySelectorAll('#dateCatPicker .cat-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cat === state.dateCat);
  });
}

function setHabitColor(hex) {
  state.habitColor = hex || DEFAULT_COLOR;
  document.querySelectorAll('#habitColorPicker .color-dot').forEach((d) => {
    d.classList.toggle('active', d.dataset.hex === state.habitColor);
  });
}

function renderHabitIconGrid(query = '') {
  const grid = document.getElementById('habitIconGrid');
  const q = query.toLowerCase().trim();
  const list = q ? ALL_ICONS.filter((ic) => (EMOJI_KEYWORDS[ic] || []).some((k) => k.includes(q))) : ALL_ICONS;
  const current = document.getElementById('habitIconInput').value.trim();
  grid.innerHTML = list.length
    ? list
        .map(
          (ic) =>
            `<button type="button" class="icon-option ${ic === current ? 'selected' : ''}" data-pick-icon="${ic}">${ic}</button>`
        )
        .join('')
    : '';

  grid.querySelectorAll('[data-pick-icon]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById('habitIconInput');
      input.value = btn.dataset.pickIcon;
      input.dataset.userEdited = 'true';
      toggleIconPopover(false);
    });
  });
}

function openHabitModal(habit = null) {
  document.getElementById('habitModalTitle').textContent = habit ? 'Edit streak' : 'New streak';
  document.getElementById('habitId').value = habit ? habit.id : '';
  document.getElementById('habitName').value = habit ? habit.name : '';
  const iconInput = document.getElementById('habitIconInput');
  iconInput.value = habit ? habit.icon || '⚡' : '⚡';
  if (habit) iconInput.dataset.userEdited = 'true';
  else delete iconInput.dataset.userEdited;

  setHabitColor(habit ? habit.color || DEFAULT_COLOR : DEFAULT_COLOR);
  document.getElementById('habitStartDate').value = toLocalDateTimeInput(habit ? habit.startDate : new Date());
  document.getElementById('deleteHabitBtn').hidden = !habit;
  toggleIconPopover(false);

  const presetsEl = document.getElementById('habitPresetsGrid');
  if (!presetsEl.children.length) {
    presetsEl.innerHTML = HABIT_PRESETS.map(
      (p, idx) => `<button type="button" class="chip" data-preset-idx="${idx}">${p.name}</button>`
    ).join('');
    presetsEl.querySelectorAll('[data-preset-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        const p = HABIT_PRESETS[Number(b.dataset.presetIdx)];
        document.getElementById('habitName').value = p.name;
        iconInput.value = p.icon;
        iconInput.dataset.userEdited = 'true';
        setHabitColor(p.color);
      });
    });
  }

  openModal('habitModal', 'habitName');
}

function setNewSpaceType(type) {
  state.newSpaceType = SPACE_TYPES[type] ? type : 'personal';
  document.querySelectorAll('#newSpaceTypePicker .space-type-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.type === state.newSpaceType);
  });
  const cfg = SPACE_TYPES[state.newSpaceType];
  const isPersonal = state.newSpaceType === 'personal';
  const wrap = document.getElementById('newSpaceMembersWrap');
  if (wrap) wrap.hidden = isPersonal;
  document.getElementById('newSpaceMembers').placeholder = cfg.hint;
  setNewSpaceColor(cfg.color);
}

function setEditSpaceType(type) {
  state.editSpaceType = SPACE_TYPES[type] ? type : 'personal';
  document.querySelectorAll('#editSpaceTypePicker .space-type-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.type === state.editSpaceType);
  });
  const isPersonal = state.editSpaceType === 'personal';
  const wrap = document.getElementById('editSpaceMembersWrap');
  if (wrap) wrap.hidden = isPersonal;
}

function openSpaceModal(tab = 'create') {
  document.getElementById('newSpaceName').value = '';
  document.getElementById('newSpaceMembers').value = '';
  document.getElementById('joinCode').value = '';
  setNewSpaceType('personal');
  setSpaceTab(tab);
  openModal('spaceModal', tab === 'create' ? 'newSpaceName' : 'joinCode');
}

function setSpaceTab(tab) {
  document.querySelectorAll('#spaceModalTabs .mtab').forEach((b) => {
    b.classList.toggle('active', b.dataset.st === tab);
  });
  document.getElementById('createSpaceForm').hidden = tab !== 'create';
  document.getElementById('joinSpaceForm').hidden = tab !== 'join';
}

function openShareModal() {
  const isOwner = state.currentSpace.role === 'owner';
  document.getElementById('shareCodeSection').hidden = !isOwner;
  document.getElementById('shareCodeValue').textContent = state.currentSpace.inviteCode || '-';
  document.getElementById('editSpaceForm').hidden = !isOwner;
  document.getElementById('leaveSpaceBtn').hidden = isOwner;
  document.getElementById('demoDataSection').hidden = !isOwner;
  document.getElementById('clearDemoBtn').disabled = !state.currentSpace.hasDemoData;
  document.getElementById('deleteSpaceBtn').hidden = !(isOwner && state.spaces.length > 1);
  document.getElementById('importSpaceBtn').hidden = !isOwner;

  document.getElementById('editSpaceName').value = state.currentSpace.name;
  document.getElementById('editSpaceMembers').value = (state.currentSpace.members || []).join(', ');
  setEditSpaceType(state.currentSpace.type || 'personal');
  setEditSpaceColor(state.currentSpace.color || DEFAULT_COLOR);

  const usersEl = document.getElementById('joinedUsersList');
  const joined = Array.isArray(state.currentSpace.joinedUsers) ? state.currentSpace.joinedUsers : [];
  const shareDetails = document.getElementById('shareDetails');
  if (shareDetails) {
    shareDetails.open = joined.length > 1 || (state.currentSpace.type && state.currentSpace.type !== 'personal');
  }
  usersEl.innerHTML = joined
    .map((u) => {
      const canKick = isOwner && u.role !== 'owner';
      return `
        <div class="line-row">
          <span class="line-main">${esc(u.name)}<span class="line-sub">${u.role === 'owner' ? 'Owner' : 'Member'}</span></span>
          ${canKick ? `<button type="button" class="btn-danger" data-kick-uid="${u.id}">Remove</button>` : ''}
        </div>
      `;
    })
    .join('');

  usersEl.querySelectorAll('[data-kick-uid]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await showConfirm({
        title: 'Remove this person?',
        message: 'They lose access immediately. The invite code also changes, so the old link stops working.',
        confirmText: 'Remove'
      });
      if (!ok) return;
      try {
        await api(`${spaceBase()}/users/${btn.dataset.kickUid}`, { method: 'DELETE' });
        await loadData();
        openShareModal();
        showToast('Person removed');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  if (!document.getElementById('shareModal').classList.contains('open')) openModal('shareModal');
}

function setNewSpaceColor(hex) {
  state.newSpaceColor = hex;
  document.querySelectorAll('#newSpaceColors .color-dot').forEach((d) => {
    d.classList.toggle('active', d.dataset.hex === hex);
  });
}

function setEditSpaceColor(hex) {
  state.editSpaceColor = hex;
  document.querySelectorAll('#editSpaceColors .color-dot').forEach((d) => {
    d.classList.toggle('active', d.dataset.hex === hex);
  });
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(label);
  } catch {
    showToast(text);
  }
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('dp_theme_v2', next);
}

function triggerContextualAdd() {
  if (state.view === 'dates') openDateModal();
  else if (state.view === 'habits') openHabitModal();
  else openItemModal();
}

// EVENTS
document.getElementById('spaceSelect').addEventListener('change', (e) => {
  switchSpace(e.target.value);
});

document.getElementById('spaceModalBtn').addEventListener('click', () => openSpaceModal('create'));
document.getElementById('shareBtn').addEventListener('click', openShareModal);

document.getElementById('copyCodeBtn').addEventListener('click', () => {
  if (state.currentSpace.inviteCode) copyText(state.currentSpace.inviteCode, 'Invite code copied');
});

document.getElementById('copyLinkBtn').addEventListener('click', () => {
  if (!state.currentSpace.inviteCode) return;
  const url = `${location.origin}/?join=${encodeURIComponent(state.currentSpace.inviteCode)}`;
  copyText(url, 'Invite link copied');
});

document.getElementById('rotateInviteBtn').addEventListener('click', async () => {
  const ok = await showConfirm({
    title: 'Generate new invite code?',
    message: 'The previous invite link and code will stop working immediately.',
    confirmText: 'Generate',
    danger: false
  });
  if (!ok) return;
  try {
    const res = await api(`${spaceBase()}/rotate-invite`, { method: 'POST' });
    state.currentSpace.inviteCode = res.inviteCode;
    document.getElementById('shareCodeValue').textContent = res.inviteCode;
    showToast('New invite code generated');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

document.querySelectorAll('#spaceModalTabs .mtab').forEach((btn) => {
  btn.addEventListener('click', () => setSpaceTab(btn.dataset.st));
});

document.querySelectorAll('#newSpaceColors .color-dot').forEach((d) => {
  d.addEventListener('click', () => setNewSpaceColor(d.dataset.hex));
});

document.querySelectorAll('#editSpaceColors .color-dot').forEach((d) => {
  d.addEventListener('click', () => setEditSpaceColor(d.dataset.hex));
});

document.querySelectorAll('#newSpaceTypePicker .space-type-btn').forEach((b) => {
  b.addEventListener('click', () => setNewSpaceType(b.dataset.type));
});

document.querySelectorAll('#editSpaceTypePicker .space-type-btn').forEach((b) => {
  b.addEventListener('click', () => setEditSpaceType(b.dataset.type));
});

document.getElementById('createSpaceForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const name = document.getElementById('newSpaceName').value.trim();
  const members = state.newSpaceType === 'personal' ? [] : document.getElementById('newSpaceMembers').value;
  if (!name) return;
  await runWithFormLock(form, async () => {
    try {
      const space = await api('/api/spaces', {
        method: 'POST',
        body: JSON.stringify({ name, color: state.newSpaceColor, type: state.newSpaceType, members })
      });
      closeModals();
      state.memberFilter = 'all';
      await switchSpace(space.id);
      if (state.newSpaceType !== 'personal') {
        openShareModal();
      } else {
        showToast('Calendar created');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
});

document.getElementById('joinSpaceForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = document.getElementById('joinCode').value.trim().toUpperCase();
  if (!code) return;
  try {
    const space = await api('/api/spaces/join', {
      method: 'POST',
      body: JSON.stringify({ code })
    });
    closeModals();
    upsertSpace(space);
    await switchSpace(space.id);
    showToast(`Joined: ${space.name}`);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

document.getElementById('editSpaceForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const name = document.getElementById('editSpaceName').value.trim();
  const members = state.editSpaceType === 'personal' ? [] : document.getElementById('editSpaceMembers').value;
  if (!name) return;
  await runWithFormLock(form, async () => {
    try {
      const updated = await api(spaceBase(), {
        method: 'PATCH',
        body: JSON.stringify({ name, color: state.editSpaceColor, type: state.editSpaceType, members })
      });
      state.currentSpace = updated;
      upsertSpace(updated);
      render();
      closeModals();
      showToast('Saved');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
});

document.getElementById('leaveSpaceBtn').addEventListener('click', async () => {
  const ok = await showConfirm({
    title: 'Leave this calendar?',
    message: 'You will need a new invite code to rejoin later.',
    confirmText: 'Leave'
  });
  if (!ok) return;
  try {
    await api(`${spaceBase()}/leave`, { method: 'POST' });
    closeModals();
    await bootWorkspace();
    showToast('Left calendar');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

function movePeriod(step) {
  const c = state.cursor;
  if (state.view === 'summary') {
    state.summaryYear += step;
  } else if (state.view === 'week') {
    c.setDate(c.getDate() + 7 * step);
  } else {
    // Going through the 1st avoids skipping a month when today is the 31st
    state.cursor = new Date(c.getFullYear(), c.getMonth() + step, 1);
    const now = new Date();
    const isThisMonth = toIso(now).slice(0, 7) === toIso(state.cursor).slice(0, 7);
    state.selectedDate = toIso(isThisMonth ? now : state.cursor);
  }
  loadData();
}

document.getElementById('prevBtn').addEventListener('click', () => movePeriod(-1));
document.getElementById('nextBtn').addEventListener('click', () => movePeriod(1));

document.getElementById('todayBtn').addEventListener('click', () => {
  const now = new Date();
  if (state.view === 'summary') {
    state.summaryYear = now.getFullYear();
    state.summaryMonth = now.getMonth() + 1;
  } else {
    state.cursor = now;
    state.selectedDate = toIso(now);
  }
  loadData();
});

let lastCalendarMode = ['today', 'week', 'month'].includes(state.view) ? state.view : 'today';

document.querySelectorAll('.tab[data-section]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sec = btn.dataset.section;
    state.view = sec === 'calendar' ? lastCalendarMode : sec;
    localStorage.setItem('dp_view', state.view);
    loadData();
  });
});

document.querySelectorAll('#calModeSwitch [data-cal-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setView(btn.dataset.calMode);
    lastCalendarMode = state.view;
    // Week and Month open on the day picked last; Today always returns to today
    if (state.view === 'today') state.selectedDate = toIso(new Date());
    state.cursor = fromIso(state.selectedDate);
    loadData();
  });
});

document.getElementById('addBtn').addEventListener('click', triggerContextualAdd);
document.getElementById('addRoutineBtn').addEventListener('click', () => openRoutineModal());

document.getElementById('goToAllDatesBtn').addEventListener('click', () => {
  setView('dates');
  render();
});

async function runWithFormLock(form, fn) {
  if (form.dataset.busy === '1') return;
  form.dataset.busy = '1';
  const btn = form.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    await fn();
  } finally {
    delete form.dataset.busy;
    if (btn) btn.disabled = false;
  }
}

document.getElementById('todayQuickAdd').addEventListener('submit', (e) => {
  e.preventDefault();
  quickAdd(e.target, toIso(new Date()));
});

document.getElementById('addFirstHabitBtn').addEventListener('click', () => openHabitModal());
document.getElementById('editHabitBtn').addEventListener('click', () => {
  const active = getActiveHabit();
  if (active) openHabitModal(active);
});
document.getElementById('certHabitBtn').addEventListener('click', downloadCertificate);
document.getElementById('milestoneCertBtn').addEventListener('click', downloadCertificate);

document.getElementById('resetHabitBtn').addEventListener('click', async () => {
  const active = getActiveHabit();
  if (!active) return;
  const ok = await showConfirm({
    title: 'Reset this streak?',
    message: `"${active.name}" starts again from 0 days, now.`,
    confirmText: 'Reset'
  });
  if (!ok) return;
  try {
    await api(`${spaceBase()}/habits/${encodeURIComponent(active.id)}/reset`, { method: 'POST' });
    showToast('Streak reset');
    await loadData();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

document.getElementById('themeBtn').addEventListener('click', toggleTheme);

document.querySelectorAll('#dateFilters .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.dateFilter = btn.dataset.cat;
    renderDates();
  });
});

document.querySelectorAll('#itemColorPicker .color-dot').forEach((dot) => {
  dot.addEventListener('click', () => setItemColor(dot.dataset.color));
});

document.querySelectorAll('#routineColorPicker .color-dot').forEach((dot) => {
  dot.addEventListener('click', () => setRoutineColor(dot.dataset.hex));
});

document.querySelectorAll('#dateCatPicker .cat-btn').forEach((btn) => {
  btn.addEventListener('click', () => setDateCat(btn.dataset.cat));
});

document.getElementById('dateRecurring').addEventListener('change', syncDateYear);

document.querySelectorAll('#habitColorPicker .color-dot').forEach((dot) => {
  dot.addEventListener('click', () => setHabitColor(dot.dataset.hex));
});

document.getElementById('habitName').addEventListener('input', (e) => {
  const iconInput = document.getElementById('habitIconInput');
  if (iconInput.dataset.userEdited !== 'true') {
    iconInput.value = autoMatchIcon(e.target.value);
  }
});

document.getElementById('habitIconInput').addEventListener('input', (e) => {
  e.target.dataset.userEdited = 'true';
});

function toggleIconPopover(open) {
  document.getElementById('habitIconPopover').hidden = !open;
  document.getElementById('habitIconBtn').setAttribute('aria-expanded', String(open));
  if (!open) return;
  document.getElementById('habitIconSearch').value = '';
  renderHabitIconGrid();
  document.getElementById('habitIconSearch').focus();
}

document.getElementById('habitIconBtn').addEventListener('click', () => {
  toggleIconPopover(document.getElementById('habitIconPopover').hidden);
});

document.getElementById('habitIconSearch').addEventListener('input', (e) => renderHabitIconGrid(e.target.value));

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', closeModals);
});

document.querySelectorAll('.modal-backdrop').forEach((bg) => {
  bg.addEventListener('mousedown', (e) => {
    if (e.target !== bg) return;
    if (bg.id === 'confirmModal') answerConfirm(false);
    else closeModals();
  });
});

document.getElementById('confirmOkBtn').addEventListener('click', () => answerConfirm(true));
document.getElementById('confirmCancelBtn').addEventListener('click', () => answerConfirm(false));

document.getElementById('itemForm').addEventListener('submit', (e) => {
  e.preventDefault();
  runWithFormLock(e.target, async () => {
    const id = document.getElementById('itemId').value;
    const assigneeEl = document.getElementById('itemAssignee');
    const payload = {
      title: document.getElementById('itemTitle').value.trim(),
      date: document.getElementById('itemDate').value,
      time: document.getElementById('itemTime').value,
      repeat: document.getElementById('itemRepeat').value,
      assignee: assigneeEl.value,
      notes: document.getElementById('itemNotes').value.trim(),
      color: state.itemColor
    };
    if (!payload.title) return;

    try {
      if (id) {
        await api(`${spaceBase()}/items/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      } else {
        await api(`${spaceBase()}/items`, { method: 'POST', body: JSON.stringify(payload) });
      }
      closeModals();
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
});

document.getElementById('deleteItemBtn').addEventListener('click', async () => {
  const id = document.getElementById('itemId').value;
  if (!id) return;
  const item = [...state.items, ...(state.searchItems || [])].find((i) => i.id === Number(id));
  if (item && item.repeat !== 'none') {
    const ok = await showConfirm({
      title: 'Delete the whole series?',
      message: `"${item.title}" repeats. Every occurrence and its history will be deleted.`,
      confirmText: 'Delete series'
    });
    if (!ok) return;
  }
  try {
    await api(`${spaceBase()}/items/${id}`, { method: 'DELETE' });
    closeModals();
    loadData();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

document.getElementById('routineForm').addEventListener('submit', (e) => {
  e.preventDefault();
  runWithFormLock(e.target, async () => {
    const id = document.getElementById('routineId').value;
    const payload = {
      title: document.getElementById('routineTitle').value.trim(),
      icon: document.getElementById('routineIcon').value.trim() || '💧',
      color: state.routineColor
    };
    if (!payload.title) return;

    try {
      if (id) {
        await api(`${spaceBase()}/routines/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        showToast('Routine saved');
      } else {
        await api(`${spaceBase()}/routines`, { method: 'POST', body: JSON.stringify(payload) });
        showToast('Routine added');
      }
      closeModals();
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
});

document.getElementById('deleteRoutineBtn').addEventListener('click', async () => {
  const id = document.getElementById('routineId').value;
  if (!id) return;
  const ok = await showConfirm({
    title: 'Delete routine?',
    message: 'This routine and its check-in history will be permanently deleted.',
    confirmText: 'Delete'
  });
  if (!ok) return;
  try {
    await api(`${spaceBase()}/routines/${id}`, { method: 'DELETE' });
    closeModals();
    showToast('Routine deleted');
    loadData();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

document.getElementById('dateForm').addEventListener('submit', (e) => {
  e.preventDefault();
  runWithFormLock(e.target, async () => {
    const id = document.getElementById('dateId').value;
    const yearRaw = document.getElementById('dateYear').value.trim();
    const payload = {
      title: document.getElementById('dateTitle').value.trim(),
      category: state.dateCat,
      day: Number(document.getElementById('dateDay').value),
      month: Number(document.getElementById('dateMonth').value),
      year: yearRaw ? Number(yearRaw) : null,
      notes: document.getElementById('dateNotes').value.trim(),
      recurring: document.getElementById('dateRecurring').checked
    };
    if (!payload.title) return;

    try {
      if (id) {
        await api(`${spaceBase()}/dates/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      } else {
        await api(`${spaceBase()}/dates`, { method: 'POST', body: JSON.stringify(payload) });
      }
      closeModals();
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
});

document.getElementById('deleteDateBtn').addEventListener('click', async () => {
  const id = document.getElementById('dateId').value;
  if (!id) return;
  const ok = await showConfirm({
    title: 'Delete this date?',
    message: `"${document.getElementById('dateTitle').value}" will be permanently deleted.`,
    confirmText: 'Delete'
  });
  if (!ok) return;
  try {
    await api(`${spaceBase()}/dates/${id}`, { method: 'DELETE' });
    closeModals();
    loadData();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

document.getElementById('habitForm').addEventListener('submit', (e) => {
  e.preventDefault();
  runWithFormLock(e.target, async () => {
    const id = document.getElementById('habitId').value;
    const startRaw = document.getElementById('habitStartDate').value;
    const payload = {
      name: document.getElementById('habitName').value.trim(),
      icon: document.getElementById('habitIconInput').value.trim() || '⚡',
      color: state.habitColor,
      startDate: startRaw ? new Date(startRaw).toISOString() : new Date().toISOString()
    };
    if (!payload.name) return;

    try {
      if (id) {
        await api(`${spaceBase()}/habits/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload)
        });
        showToast('Streak saved');
      } else {
        const created = await api(`${spaceBase()}/habits`, {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        state.activeHabitId = created.id;
        localStorage.setItem('dp_habit', created.id);
        showToast('Streak added');
      }
      closeModals();
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
});

document.getElementById('deleteHabitBtn').addEventListener('click', async () => {
  const id = document.getElementById('habitId').value;
  if (!id) return;
  const ok = await showConfirm({
    title: 'Delete streak?',
    message: 'This streak counter and its progress will be permanently deleted.',
    confirmText: 'Delete'
  });
  if (!ok) return;
  try {
    await api(`${spaceBase()}/habits/${encodeURIComponent(id)}`, { method: 'DELETE' });
    closeModals();
    showToast('Streak deleted');
    loadData();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (document.getElementById('confirmModal').classList.contains('open')) answerConfirm(false);
    else closeModals();
    return;
  }
  if (document.getElementById('appShell').hidden) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (!document.querySelector('.modal-backdrop.open')) openSearchModal();
    return;
  }
  const target = document.activeElement;
  if ((e.key === 'Enter' || e.key === ' ') && target?.matches('div[role="button"]')) {
    e.preventDefault();
    target.click();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.modal-backdrop.open')) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName)) return;
  if (e.key.toLowerCase() === 'n' && state.view !== 'summary') {
    e.preventDefault();
    triggerContextualAdd();
  } else if (['week', 'month', 'summary'].includes(state.view)) {
    if (e.key === 'ArrowLeft') movePeriod(-1);
    else if (e.key === 'ArrowRight') movePeriod(1);
  }
});

// Coming back to the tab after midnight or sleep must not show yesterday
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !document.getElementById('appShell').hidden && state.spaceId) loadData(true);
});

// Live tick for the streak counter; also redraws the page when a new day starts
let renderedDay = toIso(new Date());
setInterval(() => {
  const today = toIso(new Date());
  if (today !== renderedDay) {
    renderedDay = today;
    if (!document.getElementById('appShell').hidden && state.spaceId) loadData(true);
  }
  if (state.view === 'habits' && state.habits.length) {
    updateHabitCounter();
  }
}, 1000);

// Auth & Export handlers
document.querySelectorAll('#authTabs .mtab').forEach((btn) => {
  btn.addEventListener('click', () => setAuthTab(btn.dataset.authTab));
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const errEl = document.getElementById('loginError');
  errEl.hidden = true;
  await runWithFormLock(form, async () => {
    try {
      const res = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      document.getElementById('currentUserName').textContent = res.user.name;
      hideAuthGate();
      await bootWorkspace();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  });
});

document.getElementById('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const errEl = document.getElementById('registerError');
  errEl.hidden = true;
  await runWithFormLock(form, async () => {
    try {
      const res = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password })
      });
      document.getElementById('currentUserName').textContent = res.user.name;
      hideAuthGate();
      await bootWorkspace();
      showToast('Account created');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  });
});

document.getElementById('changePasswordForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const currentPassword = document.getElementById('curPasswordInput').value;
  const newPassword = document.getElementById('newPasswordInput').value;
  const errEl = document.getElementById('passwordError');
  errEl.hidden = true;
  await runWithFormLock(form, async () => {
    try {
      await api('/api/auth/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      form.reset();
      const details = document.getElementById('passwordChangeDetails');
      if (details) details.open = false;
      showToast('Password updated (other sessions signed out)');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  });
});

document.getElementById('deleteAccountForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const errEl = document.getElementById('deleteAccountError');
  errEl.hidden = true;
  const ok = await showConfirm({
    title: 'Delete your account?',
    message: 'Your account and all calendars you own will be permanently deleted.',
    confirmText: 'Delete account'
  });
  if (!ok) return;
  await runWithFormLock(form, async () => {
    try {
      await api('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ password: document.getElementById('deleteAccountPassword').value })
      });
      form.reset();
      document.getElementById('deleteAccountDetails').open = false;
      showAuthGate('login');
      showToast('Account deleted');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  });
});

async function handleLogout() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch {}
  closeModals();
  showAuthGate('login');
}

document.getElementById('logoutBtn').addEventListener('click', handleLogout);
document.getElementById('modalLogoutBtn').addEventListener('click', handleLogout);

document.getElementById('exportSpaceBtn').addEventListener('click', async () => {
  try {
    const backup = await api(`${spaceBase()}/export`);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `daySchedule_${state.spaceId}_${toIso(new Date())}.json`);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

document.getElementById('importSpaceBtn').addEventListener('click', () => {
  document.getElementById('importFileInput')?.click();
});

document.getElementById('importFileInput').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (file.size > 4 * 1024 * 1024) {
    showToast('File is too large (max 4 MB)', 'error');
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    showToast('Invalid JSON backup file', 'error');
    return;
  }
  const ok = await showConfirm({
    title: 'Import JSON backup?',
    message: `Items from "${file.name}" will be merged into "${state.currentSpace.name}" (duplicates are skipped).`,
    confirmText: 'Import',
    danger: false
  });
  if (!ok) return;
  try {
    const res = await api(`${spaceBase()}/import`, {
      method: 'POST',
      body: JSON.stringify(parsed)
    });
    const c = res.imported || {};
    const total = (c.items || 0) + (c.dates || 0) + (c.habits || 0) + (c.routines || 0);
    closeModals();
    await loadData();
    showToast(total ? `Imported ${total} records` : 'Nothing new to import');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

document.getElementById('deleteSpaceBtn').addEventListener('click', async () => {
  const ok = await showConfirm({
    title: `Delete "${state.currentSpace.name}"?`,
    message: 'All tasks, routines, important dates, and streak counters in this calendar will be permanently deleted.',
    confirmText: 'Delete calendar'
  });
  if (!ok) return;
  try {
    await api(spaceBase(), { method: 'DELETE' });
    closeModals();
    state.spaceId = null;
    await bootWorkspace();
    showToast('Calendar deleted');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// QUICK SEARCH (Ctrl+K)
async function openSearchModal() {
  const input = document.getElementById('searchInput');
  input.value = '';
  renderSearchResults('');
  openModal('searchModal', 'searchInput');
  // The page only holds the visible period, so search loads every task of this calendar
  try {
    state.searchItems = await api(`${spaceBase()}/items`);
    renderSearchResults(input.value);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderSearchResults(rawQuery) {
  const box = document.getElementById('searchResults');
  const q = String(rawQuery || '').trim().toLowerCase();
  const items = state.searchItems || state.items;
  const hits = [];

  if (!q) {
    box.innerHTML = '<p class="empty-line">Type to search tasks, dates, routines and streaks.</p>';
    return;
  }

  for (const it of items) {
    if (it.title.toLowerCase().includes(q) || (it.notes || '').toLowerCase().includes(q)) {
      const d = fromIso(it.date);
      const repeat = REPEAT_LABELS[it.repeat];
      const when = repeat || `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
      hits.push({ kind: 'item', ref: it, title: it.title, meta: `${when}${it.time ? `, ${it.time}` : ''}` });
    }
  }
  for (const ev of state.dates) {
    if (ev.title.toLowerCase().includes(q) || (ev.notes || '').toLowerCase().includes(q)) {
      hits.push({ kind: 'date', ref: ev, title: ev.title, meta: `${ev.day} ${MONTHS_SHORT[ev.month - 1]}` });
    }
  }
  for (const r of state.routines) {
    if (r.title.toLowerCase().includes(q)) {
      hits.push({ kind: 'routine', ref: r, title: r.title, meta: 'Routine' });
    }
  }
  for (const h of state.habits) {
    if (h.name.toLowerCase().includes(q)) {
      hits.push({ kind: 'habit', ref: h, title: h.name, meta: 'Streak' });
    }
  }

  const limited = hits.slice(0, 30);
  if (!limited.length) {
    box.innerHTML = '<p class="empty-line">Nothing found.</p>';
    return;
  }

  box.innerHTML = limited
    .map(
      (h, idx) => `
      <button type="button" class="line-row" data-hit-idx="${idx}">
        <span class="line-main line-title">${esc(h.title)}</span>
        <span class="countdown">${esc(h.meta)}</span>
      </button>
    `
    )
    .join('');

  box.querySelectorAll('[data-hit-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const hit = limited[Number(btn.dataset.hitIdx)];
      closeModals();
      if (hit.kind === 'item') openItemModal(hit.ref);
      else if (hit.kind === 'date') openDateModal(hit.ref);
      else if (hit.kind === 'routine') openRoutineModal(hit.ref);
      else {
        setActiveHabit(hit.ref.id);
        setView('habits');
        render();
      }
    });
  });
}

document.getElementById('searchBtn').addEventListener('click', openSearchModal);
document.getElementById('searchInput').addEventListener('input', (e) => renderSearchResults(e.target.value));
document.getElementById('seedDemoBtn').addEventListener('click', async () => {
  await seedDemoDataUI();
  closeModals();
});

document.getElementById('clearDemoBtn').addEventListener('click', async () => {
  await clearDemoDataUI();
  closeModals();
});

async function bootWorkspace() {
  const pendingJoin = sessionStorage.getItem('ds_pending_join');
  if (pendingJoin) {
    sessionStorage.removeItem('ds_pending_join');
    try {
      const joined = await api('/api/spaces/join', {
        method: 'POST',
        body: JSON.stringify({ code: pendingJoin })
      });
      state.spaceId = joined.id;
      showToast(`Joined: ${joined.name}`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  const list = await api('/api/spaces');
  state.spaces = list;
  state.memberFilter = 'all';
  saveSpaceId();

  const target = list.find((s) => s.id === state.spaceId) || list[0];
  if (target) {
    await switchSpace(target.id);
  }
}

// INIT
async function init() {
  const params = new URLSearchParams(location.search);
  const joinCode = params.get('join');
  if (joinCode) {
    sessionStorage.setItem('ds_pending_join', joinCode.trim().toUpperCase());
    history.replaceState({}, '', location.pathname);
  }

  try {
    const me = await api('/api/auth/me');
    registrationDisabled = Boolean(me.registrationDisabled);
    applyRegistrationMode();
    if (!me.authenticated || !me.user) {
      showAuthGate('login');
      return;
    }
    document.getElementById('currentUserName').textContent = me.user.name;
    hideAuthGate();
    await bootWorkspace();
  } catch {
    showAuthGate('login');
  }
}

init();
