const { MAX_ACCOUNTS_PER_SPACE, MAX_SPACES_PER_USER } = require('../limits');
const { VALID_SPACE_TYPES, cleanStr, validHex, cleanMembers } = require('../validation');
const { uniqueInviteCode, generateSpaceId, checkRateLimit, json, readBody } = require('../security');
const { hasDemoData, seedDemoData, clearDemoData } = require('../demo');
const { broadcast, closeStreams } = require('../live');

async function spacesRoutes({ req, res, p, ip, store, authUser }) {
  // GET /api/spaces
  if (p === '/api/spaces' && req.method === 'GET') {
    return json(res, 200, await store.listUserSpaces(authUser.id));
  }

  // POST /api/spaces
  if (p === '/api/spaces' && req.method === 'POST') {
    const b = await readBody(req);
    const name = cleanStr(b.name, 60);
    if (!name) return json(res, 400, { error: 'Name is required' });
    const userSpaces = await store.listUserSpaces(authUser.id);
    if (userSpaces.length >= MAX_SPACES_PER_USER) {
      return json(res, 400, { error: `Maximum of ${MAX_SPACES_PER_USER} calendars per account reached` });
    }
    const color = validHex(b.color) ? b.color : '#1f6f54';
    const type = VALID_SPACE_TYPES.has(b.type) ? b.type : 'personal';
    const members = cleanMembers(b.members);

    const spId = generateSpaceId();
    const inviteCode = await uniqueInviteCode(store);
    const now = new Date().toISOString();
    await store.createSpace({ id: spId, name, color, type, members, ownerId: authUser.id, inviteCode, createdAt: now });
    return json(res, 201, await store.getAuthorizedSpace(spId, authUser.id));
  }

  // POST /api/spaces/join
  if (p === '/api/spaces/join' && req.method === 'POST') {
    if (!checkRateLimit('join', ip, 15, 15 * 60 * 1000)) {
      return json(res, 429, { error: 'Too many join attempts. Please try again later.' });
    }
    const b = await readBody(req, 2048);
    const inviteCode = cleanStr(b.code, 32).toUpperCase();
    if (!inviteCode) return json(res, 400, { error: 'Please enter an invite code' });

    const spaceId = await store.getSpaceIdByInviteCode(inviteCode);
    if (!spaceId) {
      return json(res, 404, { error: 'Invalid or expired invite code' });
    }

    const joined = await store.listUserSpaces(authUser.id);
    if (!joined.some((sp) => sp.id === spaceId)) {
      if (joined.length >= MAX_SPACES_PER_USER) {
        return json(res, 400, { error: `Maximum of ${MAX_SPACES_PER_USER} calendars per account reached` });
      }
      if ((await store.countSpaceMembers(spaceId)) >= MAX_ACCOUNTS_PER_SPACE) {
        return json(res, 400, { error: 'This calendar has reached its member limit' });
      }
    }
    await store.addSpaceMember(spaceId, authUser.id, 'member', new Date().toISOString());
    broadcast(spaceId, { kind: 'space' });
    return json(res, 200, await store.getAuthorizedSpace(spaceId, authUser.id));
  }
}

async function spaceRoutes({ req, res, store, authUser, code, sub, space }) {
  if (sub === '' && req.method === 'GET') {
    const demo = await hasDemoData(store, code);
    return json(res, 200, { ...space, hasDemoData: demo });
  }

  if (sub === '' && req.method === 'DELETE') {
    if (space.role !== 'owner') {
      return json(res, 403, { error: 'Only the owner can delete this calendar' });
    }
    const userSpaces = await store.listUserSpaces(authUser.id);
    if (userSpaces.length <= 1) {
      return json(res, 400, { error: 'You cannot delete your only remaining calendar' });
    }
    await store.deleteSpace(code);
    closeStreams(() => true, code);
    return json(res, 200, { ok: true });
  }

  if (sub === '/demo' && req.method === 'POST') {
    if (space.role !== 'owner') {
      return json(res, 403, { error: 'Only the owner can load sample data' });
    }
    await seedDemoData(store, code);
    broadcast(code, { kind: 'demo' });
    return json(res, 200, { ok: true, hasDemoData: true });
  }

  if (sub === '/demo' && req.method === 'DELETE') {
    if (space.role !== 'owner') {
      return json(res, 403, { error: 'Only the owner can delete sample data' });
    }
    await clearDemoData(store, code);
    broadcast(code, { kind: 'demo' });
    return json(res, 200, { ok: true, hasDemoData: false });
  }

  if (sub === '' && req.method === 'PATCH') {
    if (space.role !== 'owner') {
      return json(res, 403, { error: 'Only the owner can edit calendar settings' });
    }
    const b = await readBody(req);
    const name = b.name !== undefined ? cleanStr(b.name, 60) : space.name;
    const color = validHex(b.color) ? b.color : space.color;
    const type = VALID_SPACE_TYPES.has(b.type) ? b.type : space.type;
    const members = b.members !== undefined ? cleanMembers(b.members) : space.members;
    if (!name) return json(res, 400, { error: 'Name is required' });
    await store.updateSpace(code, { name, color, type, members });
    broadcast(code, { kind: 'space' });
    return json(res, 200, await store.getAuthorizedSpace(code, authUser.id));
  }

  if (sub === '/rotate-invite' && req.method === 'POST') {
    if (space.role !== 'owner') {
      return json(res, 403, { error: 'Only the owner can rotate the invite code' });
    }
    const nextCode = await uniqueInviteCode(store);
    await store.updateSpaceInviteCode(code, nextCode);
    return json(res, 200, { inviteCode: nextCode });
  }

  if (sub === '/leave' && req.method === 'POST') {
    if (space.role === 'owner') {
      return json(res, 400, { error: 'The owner cannot leave their own calendar' });
    }
    await store.removeSpaceMember(code, authUser.id);
    closeStreams((c) => c.userId === authUser.id, code);
    broadcast(code, { kind: 'space' });
    return json(res, 200, { ok: true });
  }

  const kickMatch = sub.match(/^\/users\/(\d+)$/);
  if (kickMatch && req.method === 'DELETE') {
    if (space.role !== 'owner') {
      return json(res, 403, { error: 'Only the owner can remove members' });
    }
    const targetUid = Number(kickMatch[1]);
    if (targetUid === authUser.id) {
      return json(res, 400, { error: 'You cannot remove yourself' });
    }
    await store.removeSpaceMember(code, targetUid);
    // The removed person knows the old code, so it must not let them back in
    await store.updateSpaceInviteCode(code, await uniqueInviteCode(store));
    closeStreams((c) => c.userId === targetUid, code);
    broadcast(code, { kind: 'space' });
    return json(res, 200, { ok: true });
  }
}

module.exports = { spacesRoutes, spaceRoutes };
