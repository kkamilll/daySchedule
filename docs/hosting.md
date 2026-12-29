# Hosting

The app needs a running Node.js server, so GitHub Pages, Vercel and Netlify cannot host it.

## Comparison

| | On your computer | Render + MongoDB Atlas | Own server (VPS) |
| --- | --- | --- | --- |
| Database | SQLite file | MongoDB Atlas | SQLite file or MongoDB Atlas |
| Enabled by | empty `MONGO_URI` | `MONGO_URI` set | either |
| HTTPS | not needed | provided | Caddy or Nginx |

Switching between SQLite (`dayschedule.db`, path in `DB_PATH`) and MongoDB needs no code changes, only `MONGO_URI`. SQLite is enough for one copy of the app on a server with a permanent disk.

Render's free plan has no permanent disk, so an SQLite file would disappear after a restart.

## Option A: Render + MongoDB Atlas

1. Create a free cluster in [MongoDB Atlas](https://www.mongodb.com/atlas), add a database user with a strong password, allow connections from Render in Network Access and copy the connection string.
2. In [Render](https://render.com) choose **New > Blueprint** and select this repository. The settings come from `render.yaml`.
3. Paste the connection string as `MONGO_URI`. Never commit it: it contains the password.

## Option B: own server

```bash
git clone https://github.com/kkamilll/DaySchedule.git
cd DaySchedule
cp .env.example .env    # keep HOST=127.0.0.1, set CLIENT_IP_HEADER=x-forwarded-for
npm ci --omit=dev
npm start
```

Keep it running with systemd or pm2. [Caddy](https://caddyserver.com/) adds HTTPS by itself:

```
planner.example.com {
  reverse_proxy 127.0.0.1:3000
}
```

## After the first start

- Create your accounts, then set `DISABLE_REGISTRATION=true`.
- Health check: `/api/health`.

## Moving data and backups

- **Moving:** Settings > Backup and data > Export JSON, then Import JSON at the new address.
- **Backups:** export JSON regularly, or copy the SQLite file while the app is stopped. For Atlas use `mongodump`. Keep copies off the server.
