# DaySchedule

A self-hosted planner for one person, a couple, a family or a team: shared calendars, daily routines, streaks and important dates, synced live between devices.

![DaySchedule, day view](docs/screenshot.png)

## Features

- Day, week and month views with recurring tasks, quick add and search (`Ctrl+K`)
- Shared calendars with invite codes, task assignment and live sync
- Daily routines, streak counters with milestones, and a yearly summary
- Birthdays and anniversaries with countdowns
- JSON backup and restore, light and dark theme, mobile layout

## Quick start

Requires Node.js 22.13 or newer.

```bash
git clone https://github.com/kkamilll/DaySchedule.git
cd DaySchedule
npm install
npm start
```

Open http://localhost:3000 and create an account. Data is stored in a local SQLite file.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the API and security tests |
| `npm run reset-password -- user@example.com` | Set a new random password for an account |

## Configuration

Set these as environment variables or in a `.env` file (see `.env.example`).

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `HOST` | `127.0.0.1` | Use `0.0.0.0` to accept connections from other devices (default when `NODE_ENV=production`) |
| `MONGO_URI` | empty | MongoDB connection string; SQLite is used when empty |
| `DB_PATH` | `./dayschedule.db` | SQLite file |
| `DISABLE_REGISTRATION` | `false` | `true` blocks new accounts |
| `CLIENT_IP_HEADER` | empty | Header in which your proxy passes the visitor's IP, used for rate limiting |

## Deployment

The app needs a Node.js server, so static hosts such as GitHub Pages cannot run it. `render.yaml` is ready for [Render](https://render.com) with a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster: connect the repository and set `MONGO_URI`.

## Security

Passwords are hashed with scrypt and session tokens are stored only as hashes. Every calendar request is checked for membership. Requests are rate limited and origin checked, and a strict Content Security Policy is enforced. Please report vulnerabilities privately through GitHub Security Advisories.

## Author and license

Created by [Kamil](https://github.com/kkamilll). Released under the [MIT License](LICENSE). The bundled Schibsted Grotesk font is licensed under the [SIL Open Font License](public/fonts/OFL.txt).
