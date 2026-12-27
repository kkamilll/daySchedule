const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { VALID_SPACE_TYPES } = require('../validation');
const { emailTaken } = require('./errors');

function parseJsonArray(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function createSqliteStore(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS spaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#4f46e5',
      type TEXT NOT NULL DEFAULT 'personal',
      members TEXT NOT NULL DEFAULT '[]',
      owner_id INTEGER,
      invite_code TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS space_members (
      space_id TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      joined_at TEXT NOT NULL,
      PRIMARY KEY (space_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      space_id TEXT NOT NULL DEFAULT 'default',
      date TEXT NOT NULL,
      title TEXT NOT NULL,
      time TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT 'default',
      notes TEXT NOT NULL DEFAULT '',
      assignee TEXT NOT NULL DEFAULT '',
      repeat TEXT NOT NULL DEFAULT 'none',
      done INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS item_completions (
      item_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      PRIMARY KEY (item_id, date)
    );
    CREATE TABLE IF NOT EXISTS dates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      space_id TEXT NOT NULL DEFAULT 'default',
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'birthday',
      month INTEGER NOT NULL,
      day INTEGER NOT NULL,
      year INTEGER,
      recurring INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS habits (
      id TEXT PRIMARY KEY,
      space_id TEXT NOT NULL DEFAULT 'default',
      name TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT '⚡',
      color TEXT NOT NULL DEFAULT '#10b981',
      start_date TEXT NOT NULL,
      reset_history TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS routines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      space_id TEXT NOT NULL DEFAULT 'default',
      title TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT '✓',
      color TEXT NOT NULL DEFAULT '#4f46e5',
      created_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS routine_logs (
      routine_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      PRIMARY KEY (routine_id, date)
    );
  `);

  const itemCols = new Set(db.prepare('PRAGMA table_info(items)').all().map((c) => c.name));
  if (!itemCols.has('repeat')) db.exec("ALTER TABLE items ADD COLUMN repeat TEXT NOT NULL DEFAULT 'none'");
  if (!itemCols.has('assignee')) db.exec("ALTER TABLE items ADD COLUMN assignee TEXT NOT NULL DEFAULT ''");

  const spaceCols = new Set(db.prepare('PRAGMA table_info(spaces)').all().map((c) => c.name));
  if (!spaceCols.has('type')) db.exec("ALTER TABLE spaces ADD COLUMN type TEXT NOT NULL DEFAULT 'personal'");
  if (!spaceCols.has('members')) db.exec("ALTER TABLE spaces ADD COLUMN members TEXT NOT NULL DEFAULT '[]'");
  if (!spaceCols.has('owner_id')) db.exec('ALTER TABLE spaces ADD COLUMN owner_id INTEGER');
  if (!spaceCols.has('invite_code')) db.exec('ALTER TABLE spaces ADD COLUMN invite_code TEXT');

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_space_members_user ON space_members(user_id);
    CREATE INDEX IF NOT EXISTS idx_spaces_invite ON spaces(invite_code);
    CREATE INDEX IF NOT EXISTS idx_items_space_date ON items(space_id, date);
    CREATE INDEX IF NOT EXISTS idx_items_space_repeat ON items(space_id, repeat);
    CREATE INDEX IF NOT EXISTS idx_dates_space_md ON dates(space_id, month, day);
    CREATE INDEX IF NOT EXISTS idx_habits_space ON habits(space_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_routines_space ON routines(space_id, id);
    CREATE INDEX IF NOT EXISTS idx_routine_logs_date ON routine_logs(routine_id, date);
  `);

  function serializeSpace(row, role) {
    const joinedUsers = db
      .prepare(
        `SELECT u.id, u.name, sm.role
         FROM space_members sm
         JOIN users u ON u.id = sm.user_id
         WHERE sm.space_id = ?
         ORDER BY CASE WHEN sm.role = 'owner' THEN 0 ELSE 1 END, u.name ASC`
      )
      .all(row.id);
    return {
      id: row.id,
      name: row.name,
      color: row.color,
      type: VALID_SPACE_TYPES.has(row.type) ? row.type : 'personal',
      members: parseJsonArray(row.members),
      role,
      inviteCode: role === 'owner' ? row.invite_code || null : null,
      joinedUsers,
      created_at: row.created_at
    };
  }

  function serializeHabit(row) {
    return {
      id: row.id,
      name: row.name,
      icon: row.icon,
      color: row.color,
      startDate: row.start_date,
      resetHistory: parseJsonArray(row.reset_history),
      created_at: row.created_at
    };
  }

  function transaction(fn) {
    db.exec('BEGIN');
    try {
      const out = fn();
      db.exec('COMMIT');
      return out;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  function removeSpace(spaceId) {
    db.prepare('DELETE FROM item_completions WHERE item_id IN (SELECT id FROM items WHERE space_id = ?)').run(spaceId);
    db.prepare('DELETE FROM routine_logs WHERE routine_id IN (SELECT id FROM routines WHERE space_id = ?)').run(spaceId);
    for (const table of ['items', 'dates', 'habits', 'routines', 'space_members']) {
      db.prepare(`DELETE FROM ${table} WHERE space_id = ?`).run(spaceId);
    }
    db.prepare('DELETE FROM spaces WHERE id = ?').run(spaceId);
  }

  return {
    kind: 'sqlite',
    async close() {
      try { db.close(); } catch { }
    },

    // Users & Sessions
    async getUserByEmail(email) {
      return db.prepare('SELECT id, name, email, password_hash FROM users WHERE email = ?').get(email) || null;
    },
    async getUserById(userId) {
      return db.prepare('SELECT id, name, email, password_hash FROM users WHERE id = ?').get(userId) || null;
    },
    async updateUserPassword(userId, passwordHash) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, userId);
    },
    async createUser({ name, email, passwordHash, createdAt }) {
      try {
        const ins = db
          .prepare('INSERT INTO users(name, email, password_hash, created_at) VALUES (?, ?, ?, ?)')
          .run(name, email, passwordHash, createdAt);
        return { id: Number(ins.lastInsertRowid), name, email };
      } catch (err) {
        if (/UNIQUE constraint failed: users\.email/.test(err.message)) throw emailTaken();
        throw err;
      }
    },
    async deleteUser(userId) {
      transaction(() => {
        const owned = db.prepare("SELECT space_id FROM space_members WHERE user_id = ? AND role = 'owner'").all(userId);
        for (const row of owned) removeSpace(row.space_id);
        db.prepare('DELETE FROM space_members WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM users WHERE id = ?').run(userId);
      });
    },
    async createSession({ tokenHash, userId, expiresAt, createdAt }) {
      db.prepare('INSERT INTO sessions(token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
        .run(tokenHash, userId, expiresAt, createdAt);
    },
    async getSessionUser(tokenHash) {
      const row = db
        .prepare(
          `SELECT u.id, u.name, u.email, s.expires_at
           FROM sessions s
           JOIN users u ON u.id = s.user_id
           WHERE s.token_hash = ?`
        )
        .get(tokenHash);
      return row ? { id: row.id, name: row.name, email: row.email, expiresAt: row.expires_at } : null;
    },
    async deleteSession(tokenHash) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    },
    async deleteOtherSessions(userId, keepTokenHash) {
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(userId, keepTokenHash);
    },
    async purgeExpiredSessions(nowMs) {
      db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(nowMs);
    },

    // Spaces
    async inviteCodeExists(code) {
      return Boolean(db.prepare('SELECT 1 FROM spaces WHERE invite_code = ?').get(code));
    },
    async createSpace({ id, name, color, type, members, ownerId, inviteCode, createdAt }) {
      db.prepare(
        'INSERT INTO spaces(id, name, color, type, members, owner_id, invite_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(id, name, color, type, JSON.stringify(members), ownerId, inviteCode, createdAt);
      db.prepare('INSERT INTO space_members(space_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)')
        .run(id, ownerId, 'owner', createdAt);
    },
    async addSpaceMember(spaceId, userId, role, joinedAt) {
      db.prepare('INSERT OR IGNORE INTO space_members(space_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)')
        .run(spaceId, userId, role, joinedAt);
    },
    async countSpaceMembers(spaceId) {
      return Number(db.prepare('SELECT COUNT(*) AS c FROM space_members WHERE space_id = ?').get(spaceId).c);
    },
    async listUserSpaces(userId) {
      const rows = db
        .prepare(
          `SELECT s.id, s.name, s.color, s.type, s.members, s.owner_id, s.invite_code, s.created_at, sm.role
           FROM spaces s
           JOIN space_members sm ON sm.space_id = s.id
           WHERE sm.user_id = ?
           ORDER BY s.created_at ASC`
        )
        .all(userId);
      return rows.map((r) => serializeSpace(r, r.role));
    },
    async getAuthorizedSpace(spaceId, userId) {
      const row = db
        .prepare(
          `SELECT s.id, s.name, s.color, s.type, s.members, s.owner_id, s.invite_code, s.created_at, sm.role
           FROM spaces s
           JOIN space_members sm ON sm.space_id = s.id
           WHERE s.id = ? AND sm.user_id = ?`
        )
        .get(spaceId, userId);
      return row ? serializeSpace(row, row.role) : null;
    },
    async getSpaceIdByInviteCode(code) {
      const row = db.prepare('SELECT id FROM spaces WHERE invite_code = ?').get(code);
      return row ? row.id : null;
    },
    async updateSpace(spaceId, { name, color, type, members }) {
      db.prepare('UPDATE spaces SET name = ?, color = ?, type = ?, members = ? WHERE id = ?')
        .run(name, color, type, JSON.stringify(members), spaceId);
    },
    async updateSpaceInviteCode(spaceId, inviteCode) {
      db.prepare('UPDATE spaces SET invite_code = ? WHERE id = ?').run(inviteCode, spaceId);
    },
    async removeSpaceMember(spaceId, userId) {
      db.prepare('DELETE FROM space_members WHERE space_id = ? AND user_id = ?').run(spaceId, userId);
    },
    async deleteSpace(spaceId) {
      transaction(() => removeSpace(spaceId));
    },

    // Items
    async getItemsForRange(spaceId, from, to) {
      const singleRows = db
        .prepare(
          `SELECT id, date, title, time, color, notes, assignee, repeat, done, created_at
           FROM items
           WHERE space_id = ? AND repeat = 'none' AND date >= ? AND date <= ?`
        )
        .all(spaceId, from, to)
        .map((r) => ({ ...r, assignee: r.assignee || '', done: !!r.done }));

      const recurringRows = db
        .prepare(
          `SELECT id, date, title, time, color, notes, assignee, repeat, done, created_at
           FROM items
           WHERE space_id = ? AND repeat != 'none' AND date <= ?`
        )
        .all(spaceId, to);

      const compRows = db
        .prepare(
          `SELECT c.item_id, c.date
           FROM item_completions c
           JOIN items i ON i.id = c.item_id
           WHERE i.space_id = ? AND c.date >= ? AND c.date <= ?`
        )
        .all(spaceId, from, to);
      const completedSet = new Set(compRows.map((c) => `${c.item_id}:${c.date}`));

      return { singleRows, recurringRows, completedSet };
    },
    async getAllItems(spaceId) {
      return db
        .prepare(
          'SELECT id, date, title, time, color, notes, assignee, repeat, done, created_at FROM items WHERE space_id = ?'
        )
        .all(spaceId)
        .map((r) => ({ ...r, assignee: r.assignee || '', done: !!r.done }));
    },
    async createItem(spaceId, { date, title, time, color, notes, assignee, repeat, createdAt }) {
      const r = db
        .prepare(
          'INSERT INTO items(space_id, date, title, time, color, notes, assignee, repeat, done, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)'
        )
        .run(spaceId, date, title, time, color, notes, assignee, repeat, createdAt);
      return { id: Number(r.lastInsertRowid), date, title, time, color, notes, assignee, repeat, done: false, created_at: createdAt };
    },
    async getItem(spaceId, id) {
      const r = db.prepare('SELECT * FROM items WHERE id = ? AND space_id = ?').get(id, spaceId);
      return r ? { ...r, assignee: r.assignee || '', done: !!r.done } : null;
    },
    async setItemCompletion(itemId, date, done) {
      if (done) {
        db.prepare('INSERT OR IGNORE INTO item_completions(item_id, date) VALUES (?, ?)').run(itemId, date);
      } else {
        db.prepare('DELETE FROM item_completions WHERE item_id = ? AND date = ?').run(itemId, date);
      }
    },
    async listCompletions(spaceId) {
      return db
        .prepare('SELECT c.item_id, c.date FROM item_completions c JOIN items i ON i.id = c.item_id WHERE i.space_id = ?')
        .all(spaceId);
    },
    async addCompletions(itemId, dates) {
      transaction(() => {
        const stmt = db.prepare('INSERT OR IGNORE INTO item_completions(item_id, date) VALUES (?, ?)');
        for (const date of dates) stmt.run(itemId, date);
      });
    },
    async updateItem(spaceId, id, { date, title, time, color, notes, assignee, repeat, done }) {
      db.prepare(
        'UPDATE items SET date = ?, title = ?, time = ?, color = ?, notes = ?, assignee = ?, repeat = ?, done = ? WHERE id = ? AND space_id = ?'
      ).run(date, title, time, color, notes, assignee, repeat, done ? 1 : 0, id, spaceId);
    },
    async deleteItem(spaceId, id) {
      db.prepare('DELETE FROM item_completions WHERE item_id = ?').run(id);
      db.prepare('DELETE FROM items WHERE id = ? AND space_id = ?').run(id, spaceId);
    },

    // Dates
    async listDates(spaceId) {
      return db
        .prepare(
          'SELECT id, title, category, month, day, year, recurring, notes, created_at FROM dates WHERE space_id = ? ORDER BY month ASC, day ASC, title ASC'
        )
        .all(spaceId)
        .map((r) => ({ ...r, recurring: !!r.recurring }));
    },
    async createDate(spaceId, { title, category, month, day, year, recurring, notes, createdAt }) {
      const r = db
        .prepare(
          'INSERT INTO dates(space_id, title, category, month, day, year, recurring, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .run(spaceId, title, category, month, day, year, recurring ? 1 : 0, notes, createdAt);
      return { id: Number(r.lastInsertRowid), title, category, month, day, year, recurring: !!recurring, notes, created_at: createdAt };
    },
    async getDate(spaceId, id) {
      const r = db.prepare('SELECT * FROM dates WHERE id = ? AND space_id = ?').get(id, spaceId);
      return r ? { ...r, recurring: !!r.recurring } : null;
    },
    async updateDate(spaceId, id, { title, category, month, day, year, recurring, notes }) {
      db.prepare(
        'UPDATE dates SET title = ?, category = ?, month = ?, day = ?, year = ?, recurring = ?, notes = ? WHERE id = ? AND space_id = ?'
      ).run(title, category, month, day, year, recurring ? 1 : 0, notes, id, spaceId);
    },
    async deleteDate(spaceId, id) {
      db.prepare('DELETE FROM dates WHERE id = ? AND space_id = ?').run(id, spaceId);
    },

    // Habits
    async listHabits(spaceId) {
      return db
        .prepare('SELECT id, name, icon, color, start_date, reset_history, created_at FROM habits WHERE space_id = ? ORDER BY created_at ASC, id ASC')
        .all(spaceId)
        .map(serializeHabit);
    },
    async createHabit(spaceId, { id, name, icon, color, startDate, resetHistory = [], createdAt }) {
      db.prepare(
        'INSERT INTO habits(id, space_id, name, icon, color, start_date, reset_history, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(id, spaceId, name, icon, color, startDate, JSON.stringify(resetHistory), createdAt);
      return { id, name, icon, color, startDate, resetHistory, created_at: createdAt };
    },
    async getHabit(spaceId, id) {
      const r = db.prepare('SELECT * FROM habits WHERE id = ? AND space_id = ?').get(id, spaceId);
      return r ? serializeHabit(r) : null;
    },
    async updateHabit(spaceId, id, { name, icon, color, startDate, resetHistory }) {
      db.prepare(
        'UPDATE habits SET name = ?, icon = ?, color = ?, start_date = ?, reset_history = ? WHERE id = ? AND space_id = ?'
      ).run(name, icon, color, startDate, JSON.stringify(resetHistory || []), id, spaceId);
    },
    async deleteHabit(spaceId, id) {
      db.prepare('DELETE FROM habits WHERE id = ? AND space_id = ?').run(id, spaceId);
    },

    // Routines
    async listRoutines(spaceId) {
      return db
        .prepare('SELECT id, title, icon, color, created_at FROM routines WHERE space_id = ? ORDER BY id ASC')
        .all(spaceId);
    },
    async getRoutineLogs(routineId, limit = 90) {
      return db
        .prepare('SELECT date FROM routine_logs WHERE routine_id = ? ORDER BY date DESC LIMIT ?')
        .all(routineId, limit)
        .map((l) => l.date);
    },
    async getRoutineLogsInRange(routineIds, from, to) {
      if (!routineIds.length) return [];
      const placeholders = routineIds.map(() => '?').join(',');
      return db
        .prepare(`SELECT routine_id, date FROM routine_logs WHERE routine_id IN (${placeholders}) AND date >= ? AND date <= ?`)
        .all(...routineIds, from, to);
    },
    async createRoutine(spaceId, { title, icon, color, createdAt }) {
      const r = db
        .prepare('INSERT INTO routines(space_id, title, icon, color, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(spaceId, title, icon, color, createdAt);
      return { id: Number(r.lastInsertRowid), title, icon, color, created_at: createdAt };
    },
    async getRoutine(spaceId, id) {
      return db.prepare('SELECT id, title, icon, color, created_at FROM routines WHERE id = ? AND space_id = ?').get(id, spaceId) || null;
    },
    async toggleRoutineLog(routineId, date) {
      const has = db.prepare('SELECT 1 FROM routine_logs WHERE routine_id = ? AND date = ?').get(routineId, date);
      if (has) {
        db.prepare('DELETE FROM routine_logs WHERE routine_id = ? AND date = ?').run(routineId, date);
        return false;
      }
      db.prepare('INSERT OR IGNORE INTO routine_logs(routine_id, date) VALUES (?, ?)').run(routineId, date);
      return true;
    },
    async addRoutineLogs(routineId, dates) {
      transaction(() => {
        const stmt = db.prepare('INSERT OR IGNORE INTO routine_logs(routine_id, date) VALUES (?, ?)');
        for (const date of dates) stmt.run(routineId, date);
      });
    },
    async updateRoutine(spaceId, id, { title, icon, color }) {
      db.prepare('UPDATE routines SET title = ?, icon = ?, color = ? WHERE id = ? AND space_id = ?')
        .run(title, icon, color, id, spaceId);
    },
    async deleteRoutine(spaceId, id) {
      db.prepare('DELETE FROM routine_logs WHERE routine_id = ?').run(id);
      db.prepare('DELETE FROM routines WHERE id = ? AND space_id = ?').run(id, spaceId);
    }
  };
}

module.exports = { createSqliteStore };
