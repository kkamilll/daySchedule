// Usage: npm run reset-password -- user@example.com
// Sets a new random password for the account and signs out all of its sessions.
const crypto = require('crypto');
const { createStore } = require('../src/store');
const { hashPassword } = require('../src/security');
const { MONGO_URI, DB_PATH } = require('../src/config');

(async () => {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  if (!email) {
    console.error('Usage: npm run reset-password -- user@example.com');
    process.exit(1);
  }
  const store = await createStore({ mongoUri: MONGO_URI, dbPath: DB_PATH });
  try {
    const user = await store.getUserByEmail(email);
    if (!user) {
      console.error(`No account found for ${email}`);
      process.exitCode = 1;
      return;
    }
    const password = crypto.randomBytes(12).toString('base64url');
    await store.updateUserPassword(user.id, await hashPassword(password));
    await store.deleteOtherSessions(user.id, '');
    console.log(`New password for ${email}: ${password}`);
    console.log('Sign in and change it under Settings.');
  } finally {
    await store.close();
  }
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
