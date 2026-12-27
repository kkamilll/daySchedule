const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');

const ROOT = path.resolve(__dirname, '..');

// Set TEST_MONGO_URI (server address without a database name) to run the suite on MongoDB
const MONGO_SERVER = (process.env.TEST_MONGO_URI || '').replace(/\/+$/, '');

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

// Starts the app on a free port with its own empty database; stop() removes that database
async function startApp(extraEnv = {}) {
  const port = await freePort();
  const name = `dayschedule_test_${crypto.randomBytes(6).toString('hex')}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dayschedule-'));
  const mongoUri = MONGO_SERVER && `${MONGO_SERVER}/${name}`;
  const env = {
    ...process.env,
    PORT: String(port),
    HOST: '127.0.0.1',
    DB_PATH: path.join(dir, 'test.db'),
    MONGO_URI: mongoUri,
    CLIENT_IP_HEADER: '',
    DISABLE_REGISTRATION: 'false',
    ...extraEnv
  };
  const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'inherit'] });
  const exited = new Promise((resolve) => child.once('exit', resolve));

  async function stop() {
    child.kill();
    await exited;
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    if (!mongoUri) return;
    const { MongoClient } = require('mongodb');
    const client = await MongoClient.connect(mongoUri);
    await client.db().dropDatabase();
    await client.close();
  }

  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Server did not start within 15 s')), 15000);
      child.stdout.on('data', (chunk) => {
        if (!String(chunk).includes('DaySchedule')) return;
        clearTimeout(timer);
        resolve();
      });
      exited.then((code) => {
        clearTimeout(timer);
        reject(new Error(`Server exited with code ${code}`));
      });
    });
  } catch (err) {
    await stop();
    throw err;
  }

  const baseUrl = `http://127.0.0.1:${port}`;

  async function req(urlPath, { method = 'GET', body, cookie, origin = baseUrl, headers = {} } = {}) {
    const res = await fetch(baseUrl + urlPath, {
      method,
      headers: {
        Origin: origin,
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(cookie && { Cookie: cookie }),
        ...headers
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const setCookie = res.headers.get('set-cookie');
    return {
      status: res.status,
      data: await res.json().catch(() => ({})),
      cookie: setCookie ? setCookie.split(';')[0] : cookie
    };
  }

  // Registers an account and returns its cookie and first calendar, without sample data
  async function newUser(userName, password = 'Password123!') {
    const email = `${userName.toLowerCase()}@example.com`;
    const { status, cookie } = await req('/api/auth/register', { method: 'POST', body: { name: userName, email, password } });
    if (status !== 201) throw new Error(`Registration failed with ${status}`);
    const [space] = (await req('/api/spaces', { cookie })).data;
    await req(`/api/spaces/${space.id}/demo`, { method: 'DELETE', cookie });
    const call = (urlPath, method = 'GET', body = undefined) => req(urlPath, { method, body, cookie });
    return { email, password, cookie, space, base: `/api/spaces/${space.id}`, call };
  }

  const runScript = (script, ...args) => promisify(execFile)(process.execPath, [script, ...args], { cwd: ROOT, env });

  return { port, baseUrl, req, newUser, runScript, stop, dbKind: mongoUri ? 'mongodb' : 'sqlite' };
}

module.exports = { startApp };
