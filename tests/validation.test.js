const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { validDate, cleanMembers, cleanPastDates, expandRecurringItems, computeRoutineStreak } = require('../src/validation');
const { hashPassword, verifyPassword, needsRehash, rateLimitIp } = require('../src/security');
const crypto = require('node:crypto');

const occurrences = (repeat, date, from, to) =>
  expandRecurringItems([{ id: 1, date, repeat }], new Set(), from, to).map((i) => i.date);

describe('Dates and repetition', () => {
  it('accepts only real calendar days', () => {
    assert.ok(validDate('2024-02-29'));
    for (const bad of ['2026-02-29', '2026-13-01', '2026-1-1', '1969-12-31', '', null]) assert.ok(!validDate(bad), String(bad));
  });

  it('never repeats a task before its first day', () => {
    assert.deepEqual(occurrences('daily', '2026-05-03', '2026-05-01', '2026-05-05'), ['2026-05-03', '2026-05-04', '2026-05-05']);
  });

  it('repeats on weekdays, weekly and monthly', () => {
    assert.deepEqual(occurrences('weekdays', '2026-05-01', '2026-05-01', '2026-05-05'), ['2026-05-01', '2026-05-04', '2026-05-05']);
    assert.deepEqual(occurrences('weekly', '2026-05-01', '2026-05-01', '2026-05-15'), ['2026-05-01', '2026-05-08', '2026-05-15']);
    assert.deepEqual(occurrences('monthly', '2024-01-31', '2024-02-01', '2024-04-30'), ['2024-02-29', '2024-03-31', '2024-04-30']);
  });

  it('counts a streak that is not checked in yet today', () => {
    const days = new Set(['2026-02-28', '2026-03-01', '2026-03-02']);
    assert.equal(computeRoutineStreak(days, '2026-03-02'), 3);
    assert.equal(computeRoutineStreak(days, '2026-03-03'), 3);
    assert.equal(computeRoutineStreak(days, '2026-03-04'), 0);
  });

  it('cleans member names and history', () => {
    assert.deepEqual(cleanMembers(' Ann, ben,ANN,, '), ['Ann', 'ben']);
    assert.deepEqual(cleanPastDates(['2026-01-01', '2026-01-01', 'x', 7, '2149-01-01'], 10), ['2026-01-01']);
  });
});

describe('Rate limit address', () => {
  it('groups IPv6 addresses by network and keeps IPv4 as it is', () => {
    assert.equal(rateLimitIp('203.0.113.7'), '203.0.113.7');
    assert.equal(rateLimitIp('::ffff:203.0.113.7'), '::ffff:203.0.113.7');
    assert.equal(rateLimitIp('2001:db8:1:2:aaaa::1'), '2001:db8:1:2::/64');
    assert.equal(rateLimitIp('2001:0db8:1:2::ffff'), '2001:db8:1:2::/64');
    assert.equal(rateLimitIp('2001:db8::1'), '2001:db8:0:0::/64');
    assert.equal(rateLimitIp('unknown'), 'unknown');
  });
});

describe('Passwords', () => {
  it('verifies current and older hashes', async () => {
    const hash = await hashPassword('secret');
    assert.ok(await verifyPassword('secret', hash));
    assert.ok(!(await verifyPassword('Secret', hash)));
    assert.ok(!needsRehash(hash));

    const older = `salt:${crypto.scryptSync('secret', 'salt', 64).toString('hex')}`;
    assert.ok(await verifyPassword('secret', older));
    assert.ok(needsRehash(older));
    assert.ok(!(await verifyPassword('secret', null)));
  });
});
