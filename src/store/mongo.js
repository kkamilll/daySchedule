const { MongoClient } = require('mongodb');
const { VALID_SPACE_TYPES } = require('../validation');
const { emailTaken } = require('./errors');

async function createMongoStore(mongoUri) {
  const client = new MongoClient(mongoUri, {
    serverSelectionTimeoutMS: 8000,
    maxPoolSize: 10
  });
  await client.connect();
  const db = client.db();

  const counters = db.collection('counters');
  const users = db.collection('users');
  const sessions = db.collection('sessions');
  const spaces = db.collection('spaces');
  const spaceMembers = db.collection('space_members');
  const items = db.collection('items');
  const itemCompletions = db.collection('item_completions');
  const dates = db.collection('dates');
  const habits = db.collection('habits');
  const routines = db.collection('routines');
  const routineLogs = db.collection('routine_logs');

  await Promise.all([
    users.createIndex({ email: 1 }, { unique: true }),
    users.createIndex({ id: 1 }, { unique: true }),
    sessions.createIndex({ token_hash: 1 }, { unique: true }),
    sessions.createIndex({ expiresAtDate: 1 }, { expireAfterSeconds: 0 }),
    spaces.createIndex({ id: 1 }, { unique: true }),
    spaces.createIndex({ invite_code: 1 }),
    spaceMembers.createIndex({ space_id: 1, user_id: 1 }, { unique: true }),
    spaceMembers.createIndex({ user_id: 1 }),
    items.createIndex({ space_id: 1, date: 1 }),
    items.createIndex({ id: 1 }, { unique: true }),
    itemCompletions.createIndex({ item_id: 1, date: 1 }, { unique: true }),
    dates.createIndex({ space_id: 1, month: 1, day: 1 }),
    dates.createIndex({ id: 1 }, { unique: true }),
    habits.createIndex({ space_id: 1, id: 1 }, { unique: true }),
    routines.createIndex({ space_id: 1, id: 1 }),
    routines.createIndex({ id: 1 }, { unique: true }),
    routineLogs.createIndex({ routine_id: 1, date: 1 }, { unique: true })
  ]);

  async function nextSeq(name) {
    const res = await counters.findOneAndUpdate(
      { _id: name },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after' }
    );
    return Number(res.seq);
  }

  async function serializeSpace(doc, role) {
    const memberships = await spaceMembers.find({ space_id: String(doc.id) }).toArray();
    const uids = memberships.map((m) => m.user_id);
    const userDocs = uids.length ? await users.find({ id: { $in: uids } }).toArray() : [];
    const nameById = new Map(userDocs.map((u) => [u.id, u.name]));
    const joinedUsers = memberships
      .map((m) => ({ id: m.user_id, name: nameById.get(m.user_id) || 'User', role: m.role }))
      .sort((a, b) => (a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : a.name.localeCompare(b.name, 'en')));

    return {
      id: doc.id,
      name: doc.name,
      color: doc.color,
      type: VALID_SPACE_TYPES.has(doc.type) ? doc.type : 'personal',
      members: Array.isArray(doc.members) ? doc.members : [],
      role,
      inviteCode: role === 'owner' ? doc.invite_code || null : null,
      joinedUsers,
      created_at: doc.created_at
    };
  }

  async function removeSpace(spaceId) {
    const sid = String(spaceId);
    const itemIds = (await items.find({ space_id: sid }, { projection: { id: 1 } }).toArray()).map((r) => r.id);
    if (itemIds.length) await itemCompletions.deleteMany({ item_id: { $in: itemIds } });
    const routineIds = (await routines.find({ space_id: sid }, { projection: { id: 1 } }).toArray()).map((r) => r.id);
    if (routineIds.length) await routineLogs.deleteMany({ routine_id: { $in: routineIds } });
    await Promise.all([
      items.deleteMany({ space_id: sid }),
      dates.deleteMany({ space_id: sid }),
      habits.deleteMany({ space_id: sid }),
      routines.deleteMany({ space_id: sid }),
      spaceMembers.deleteMany({ space_id: sid }),
      spaces.deleteOne({ id: sid })
    ]);
  }

  return {
    kind: 'mongodb',
    async close() {
      try { await client.close(); } catch { }
    },

    // Users & Sessions
    async getUserByEmail(email) {
      return users.findOne({ email: String(email) }, { projection: { _id: 0 } });
    },
    async getUserById(userId) {
      return users.findOne({ id: Number(userId) }, { projection: { _id: 0 } });
    },
    async updateUserPassword(userId, passwordHash) {
      await users.updateOne({ id: Number(userId) }, { $set: { password_hash: String(passwordHash) } });
    },
    async createUser({ name, email, passwordHash, createdAt }) {
      const id = await nextSeq('users');
      try {
        await users.insertOne({ id, name: String(name), email: String(email), password_hash: String(passwordHash), created_at: createdAt });
      } catch (err) {
        if (err.code === 11000) throw emailTaken();
        throw err;
      }
      return { id, name, email };
    },
    async deleteUser(userId) {
      const uid = Number(userId);
      const owned = await spaceMembers.find({ user_id: uid, role: 'owner' }).toArray();
      for (const row of owned) await removeSpace(row.space_id);
      await spaceMembers.deleteMany({ user_id: uid });
      await sessions.deleteMany({ user_id: uid });
      await users.deleteOne({ id: uid });
    },
    async createSession({ tokenHash, userId, expiresAt, createdAt }) {
      await sessions.insertOne({
        token_hash: String(tokenHash),
        user_id: Number(userId),
        expires_at: Number(expiresAt),
        expiresAtDate: new Date(expiresAt),
        created_at: createdAt
      });
    },
    async getSessionUser(tokenHash) {
      const s = await sessions.findOne({ token_hash: String(tokenHash) });
      if (!s) return null;
      const u = await users.findOne({ id: Number(s.user_id) });
      if (!u) return null;
      return { id: u.id, name: u.name, email: u.email, expiresAt: s.expires_at };
    },
    async deleteSession(tokenHash) {
      await sessions.deleteOne({ token_hash: String(tokenHash) });
    },
    async deleteOtherSessions(userId, keepTokenHash) {
      await sessions.deleteMany({ user_id: Number(userId), token_hash: { $ne: String(keepTokenHash) } });
    },
    async purgeExpiredSessions(nowMs) {
      await sessions.deleteMany({ expires_at: { $lt: Number(nowMs) } });
    },

    // Spaces
    async inviteCodeExists(code) {
      return Boolean(await spaces.findOne({ invite_code: String(code) }, { projection: { _id: 1 } }));
    },
    async createSpace({ id, name, color, type, members, ownerId, inviteCode, createdAt }) {
      await spaces.insertOne({
        id: String(id),
        name: String(name),
        color: String(color),
        type: String(type),
        members: Array.isArray(members) ? members : [],
        owner_id: Number(ownerId),
        invite_code: String(inviteCode),
        created_at: createdAt
      });
      await spaceMembers.insertOne({
        space_id: String(id),
        user_id: Number(ownerId),
        role: 'owner',
        joined_at: createdAt
      });
    },
    async addSpaceMember(spaceId, userId, role, joinedAt) {
      await spaceMembers.updateOne(
        { space_id: String(spaceId), user_id: Number(userId) },
        { $setOnInsert: { space_id: String(spaceId), user_id: Number(userId), role: String(role), joined_at: joinedAt } },
        { upsert: true }
      );
    },
    async countSpaceMembers(spaceId) {
      return spaceMembers.countDocuments({ space_id: String(spaceId) });
    },
    async listUserSpaces(userId) {
      const mems = await spaceMembers.find({ user_id: Number(userId) }).toArray();
      if (!mems.length) return [];
      const roleMap = new Map(mems.map((m) => [m.space_id, m.role]));
      const spDocs = await spaces.find({ id: { $in: mems.map((m) => m.space_id) } }).sort({ created_at: 1 }).toArray();
      return Promise.all(spDocs.map((d) => serializeSpace(d, roleMap.get(d.id) || 'member')));
    },
    async getAuthorizedSpace(spaceId, userId) {
      const mem = await spaceMembers.findOne({ space_id: String(spaceId), user_id: Number(userId) });
      if (!mem) return null;
      const doc = await spaces.findOne({ id: String(spaceId) });
      if (!doc) return null;
      return serializeSpace(doc, mem.role);
    },
    async getSpaceIdByInviteCode(code) {
      const doc = await spaces.findOne({ invite_code: String(code) }, { projection: { id: 1 } });
      return doc ? doc.id : null;
    },
    async updateSpace(spaceId, { name, color, type, members }) {
      await spaces.updateOne(
        { id: String(spaceId) },
        { $set: { name: String(name), color: String(color), type: String(type), members: Array.isArray(members) ? members : [] } }
      );
    },
    async updateSpaceInviteCode(spaceId, inviteCode) {
      await spaces.updateOne({ id: String(spaceId) }, { $set: { invite_code: String(inviteCode) } });
    },
    async removeSpaceMember(spaceId, userId) {
      await spaceMembers.deleteOne({ space_id: String(spaceId), user_id: Number(userId) });
    },
    async deleteSpace(spaceId) {
      await removeSpace(spaceId);
    },

    // Items
    async getItemsForRange(spaceId, from, to) {
      const singleRows = (await items.find({
        space_id: String(spaceId),
        repeat: 'none',
        date: { $gte: String(from), $lte: String(to) }
      }, { projection: { _id: 0 } }).toArray()).map((r) => ({ ...r, assignee: r.assignee || '', done: !!r.done }));

      const recurringRows = await items.find({
        space_id: String(spaceId),
        repeat: { $ne: 'none' },
        date: { $lte: String(to) }
      }, { projection: { _id: 0 } }).toArray();

      const recIds = recurringRows.map((r) => r.id);
      const compRows = recIds.length
        ? await itemCompletions.find({ item_id: { $in: recIds }, date: { $gte: String(from), $lte: String(to) } }).toArray()
        : [];
      const completedSet = new Set(compRows.map((c) => `${c.item_id}:${c.date}`));
      return { singleRows, recurringRows, completedSet };
    },
    async getAllItems(spaceId) {
      return (await items.find({ space_id: String(spaceId) }, { projection: { _id: 0 } }).toArray())
        .map((r) => ({ ...r, assignee: r.assignee || '', done: !!r.done }));
    },
    async createItem(spaceId, { date, title, time, color, notes, assignee, repeat, createdAt }) {
      const id = await nextSeq('items');
      const doc = { id, space_id: String(spaceId), date, title, time, color, notes, assignee, repeat, done: false, created_at: createdAt };
      await items.insertOne(doc);
      return { id, date, title, time, color, notes, assignee, repeat, done: false, created_at: createdAt };
    },
    async getItem(spaceId, id) {
      const r = await items.findOne({ id: Number(id), space_id: String(spaceId) }, { projection: { _id: 0 } });
      return r ? { ...r, assignee: r.assignee || '', done: !!r.done } : null;
    },
    async setItemCompletion(itemId, date, done) {
      if (done) {
        await itemCompletions.updateOne(
          { item_id: Number(itemId), date: String(date) },
          { $setOnInsert: { item_id: Number(itemId), date: String(date) } },
          { upsert: true }
        );
      } else {
        await itemCompletions.deleteOne({ item_id: Number(itemId), date: String(date) });
      }
    },
    async listCompletions(spaceId) {
      const ids = (await items.find({ space_id: String(spaceId) }, { projection: { id: 1 } }).toArray()).map((r) => r.id);
      if (!ids.length) return [];
      return itemCompletions.find({ item_id: { $in: ids } }, { projection: { _id: 0 } }).toArray();
    },
    async addCompletions(itemId, dates) {
      if (!dates.length) return;
      await itemCompletions.bulkWrite(dates.map((date) => {
        const key = { item_id: Number(itemId), date: String(date) };
        return { updateOne: { filter: key, update: { $setOnInsert: key }, upsert: true } };
      }));
    },
    async updateItem(spaceId, id, { date, title, time, color, notes, assignee, repeat, done }) {
      await items.updateOne(
        { id: Number(id), space_id: String(spaceId) },
        { $set: { date, title, time, color, notes, assignee, repeat, done: !!done } }
      );
    },
    async deleteItem(spaceId, id) {
      await itemCompletions.deleteMany({ item_id: Number(id) });
      await items.deleteOne({ id: Number(id), space_id: String(spaceId) });
    },

    // Dates
    async listDates(spaceId) {
      return (await dates.find({ space_id: String(spaceId) }, { projection: { _id: 0 } }).sort({ month: 1, day: 1, title: 1 }).toArray())
        .map((r) => ({ ...r, recurring: !!r.recurring }));
    },
    async createDate(spaceId, { title, category, month, day, year, recurring, notes, createdAt }) {
      const id = await nextSeq('dates');
      await dates.insertOne({ id, space_id: String(spaceId), title, category, month, day, year, recurring: !!recurring, notes, created_at: createdAt });
      return { id, title, category, month, day, year, recurring: !!recurring, notes, created_at: createdAt };
    },
    async getDate(spaceId, id) {
      const r = await dates.findOne({ id: Number(id), space_id: String(spaceId) }, { projection: { _id: 0 } });
      return r ? { ...r, recurring: !!r.recurring } : null;
    },
    async updateDate(spaceId, id, { title, category, month, day, year, recurring, notes }) {
      await dates.updateOne(
        { id: Number(id), space_id: String(spaceId) },
        { $set: { title, category, month, day, year, recurring: !!recurring, notes } }
      );
    },
    async deleteDate(spaceId, id) {
      await dates.deleteOne({ id: Number(id), space_id: String(spaceId) });
    },

    // Habits
    async listHabits(spaceId) {
      return (await habits.find({ space_id: String(spaceId) }, { projection: { _id: 0 } }).sort({ created_at: 1, id: 1 }).toArray())
        .map((r) => ({
          id: r.id,
          name: r.name,
          icon: r.icon,
          color: r.color,
          startDate: r.startDate,
          resetHistory: Array.isArray(r.resetHistory) ? r.resetHistory : [],
          created_at: r.created_at
        }));
    },
    async createHabit(spaceId, { id, name, icon, color, startDate, resetHistory = [], createdAt }) {
      await habits.insertOne({ id: String(id), space_id: String(spaceId), name, icon, color, startDate, resetHistory, created_at: createdAt });
      return { id, name, icon, color, startDate, resetHistory, created_at: createdAt };
    },
    async getHabit(spaceId, id) {
      const r = await habits.findOne({ id: String(id), space_id: String(spaceId) }, { projection: { _id: 0 } });
      if (!r) return null;
      return { id: r.id, name: r.name, icon: r.icon, color: r.color, startDate: r.startDate, resetHistory: Array.isArray(r.resetHistory) ? r.resetHistory : [], created_at: r.created_at };
    },
    async updateHabit(spaceId, id, { name, icon, color, startDate, resetHistory }) {
      await habits.updateOne(
        { id: String(id), space_id: String(spaceId) },
        { $set: { name, icon, color, startDate, resetHistory: Array.isArray(resetHistory) ? resetHistory : [] } }
      );
    },
    async deleteHabit(spaceId, id) {
      await habits.deleteOne({ id: String(id), space_id: String(spaceId) });
    },

    // Routines
    async listRoutines(spaceId) {
      return routines.find({ space_id: String(spaceId) }, { projection: { _id: 0 } }).sort({ id: 1 }).toArray();
    },
    async getRoutineLogs(routineId, limit = 90) {
      return (await routineLogs.find({ routine_id: Number(routineId) }).sort({ date: -1 }).limit(limit).toArray()).map((l) => l.date);
    },
    async getRoutineLogsInRange(routineIds, from, to) {
      if (!routineIds.length) return [];
      return routineLogs.find({
        routine_id: { $in: routineIds.map(Number) },
        date: { $gte: String(from), $lte: String(to) }
      }, { projection: { _id: 0, routine_id: 1, date: 1 } }).toArray();
    },
    async createRoutine(spaceId, { title, icon, color, createdAt }) {
      const id = await nextSeq('routines');
      await routines.insertOne({ id, space_id: String(spaceId), title, icon, color, created_at: createdAt });
      return { id, title, icon, color, created_at: createdAt };
    },
    async getRoutine(spaceId, id) {
      return routines.findOne({ id: Number(id), space_id: String(spaceId) }, { projection: { _id: 0 } });
    },
    async toggleRoutineLog(routineId, date) {
      const existing = await routineLogs.findOne({ routine_id: Number(routineId), date: String(date) });
      if (existing) {
        await routineLogs.deleteOne({ routine_id: Number(routineId), date: String(date) });
        return false;
      }
      await routineLogs.insertOne({ routine_id: Number(routineId), date: String(date) });
      return true;
    },
    async addRoutineLogs(routineId, dates) {
      if (!dates.length) return;
      await routineLogs.bulkWrite(dates.map((date) => {
        const key = { routine_id: Number(routineId), date: String(date) };
        return { updateOne: { filter: key, update: { $setOnInsert: key }, upsert: true } };
      }));
    },
    async updateRoutine(spaceId, id, { title, icon, color }) {
      await routines.updateOne({ id: Number(id), space_id: String(spaceId) }, { $set: { title, icon, color } });
    },
    async deleteRoutine(spaceId, id) {
      await routineLogs.deleteMany({ routine_id: Number(id) });
      await routines.deleteOne({ id: Number(id), space_id: String(spaceId) });
    }
  };
}

module.exports = { createMongoStore };
