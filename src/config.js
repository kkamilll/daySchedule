const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');

// Auto-load local .env file if present (never overrides existing hosting env vars)
const ENV_FILE = path.join(ROOT_DIR, '.env');
if (fs.existsSync(ENV_FILE) && typeof process.loadEnvFile === 'function') {
  try { process.loadEnvFile(ENV_FILE); } catch {}
}

module.exports = {
  ROOT_DIR,
  PORT: Number(process.env.PORT) || 3000,
  // Local runs stay on this machine unless HOST says otherwise; hosting platforms need 0.0.0.0
  HOST: process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1'),
  // Header the hosting proxy always overwrites with the visitor's IP. Empty = trust only the socket.
  CLIENT_IP_HEADER: (process.env.CLIENT_IP_HEADER || '').trim().toLowerCase(),
  MONGO_URI: (process.env.MONGO_URI || '').trim(),
  DISABLE_REGISTRATION: /^(1|true|yes)$/i.test(String(process.env.DISABLE_REGISTRATION || '').trim()),
  DB_PATH: path.resolve(process.env.DB_PATH || path.join(ROOT_DIR, 'dayschedule.db')),
  PUBLIC_DIR: path.resolve(ROOT_DIR, 'public'),
  SESSION_TTL_SEC: 60 * 60 * 24 * 30,
  COOKIE_NAME: 'ds_sid',
  MAX_SSE_PER_SPACE: 50,
  SSE_MAX_AGE_MS: 60 * 60 * 1000,
  MAX_RANGE_DAYS: 62,
  MAX_BACKUP_BYTES: 4 * 1024 * 1024,
  MAX_HISTORY_PER_ENTRY: 4000,
  MAX_ACCOUNTS_PER_SPACE: 50,
  MAX_SPACES_PER_USER: 10,
  MAX_ITEMS_PER_DAY: 30,
  MAX_ITEMS_PER_SPACE: 1000,
  MAX_DATES_PER_SPACE: 200,
  MAX_HABITS_PER_SPACE: 20,
  MAX_ROUTINES_PER_SPACE: 20,
  MAX_MEMBERS_PER_SPACE: 15
};
