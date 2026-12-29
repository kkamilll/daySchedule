# Hosting

## Comparison

| | GitHub Pages (demo) | Your computer | Own server (VPS) | Render or similar | Later: several servers |
| --- | --- | --- | --- | --- | --- |
| **Database** | none | SQLite | SQLite or MongoDB | MongoDB Atlas | MongoDB |
| **Where the data is** | in the browser tab, gone after a reload | `dayschedule.db` file | on the server or in Atlas | in Atlas | in Atlas or your own cluster |
| **HTTPS** | provided | not needed | Caddy or Nginx | provided | load balancer |
| **Code changes** | none | none | none | none | live sync and rate limits need shared storage, now they live in the memory of one process |

`MONGO_URI` decides about the database: empty means SQLite (path in `DB_PATH`), set means MongoDB. Render's free plan has no permanent disk, so an SQLite file would disappear there after a restart.

## Demo on GitHub Pages

`npm run build:demo` bundles the interface with the API routes and an in-memory store, so no server is needed. The `Demo` workflow publishes it after each push to `main`.

Set once: repository **Settings > Pages > Source: GitHub Actions**.

## Render + MongoDB Atlas

1. Create a free cluster in [MongoDB Atlas](https://www.mongodb.com/atlas), add a database user with a strong password, allow connections from Render in Network Access and copy the connection string.
2. In [Render](https://render.com) choose **New > Blueprint** and select this repository. The settings come from `render.yaml`.
3. Paste the connection string as `MONGO_URI`. Never commit it: it contains the password.

## Own server (VPS)

```bash
git clone https://github.com/kkamilll/daySchedule.git
cd daySchedule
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
