# DaySchedule

[![Tests](https://github.com/kkamilll/daySchedule/actions/workflows/test.yml/badge.svg)](https://github.com/kkamilll/daySchedule/actions/workflows/test.yml)

A self-hosted planner for one person, a couple, a family or a team: shared calendars, daily routines, streaks and important dates, synced live between devices.

**[Live demo](https://kkamilll.github.io/daySchedule/)** - sample data, runs entirely in your browser, no account needed.

![DaySchedule, day view](docs/screenshot.png)

## Features

- **Calendar:** day, week and month views, recurring tasks, quick add and search (`Ctrl+K`)
- **Sharing:** shared calendars with invite codes, task assignment and live sync
- **Habits:** daily routines, streak counters with milestones, yearly summary
- **Dates:** birthdays and anniversaries with countdowns
- **Comfort:** JSON backup and restore, light and dark theme, mobile layout

## Getting started

Requires Node.js 22.13 or newer.

```bash
npm install
npm start    # http://localhost:3000
```

Create an account on the first visit. Data is stored in a local SQLite file.

| Command | Description |
| --- | --- |
| `npm test` | API and security tests; set `TEST_MONGO_URI=mongodb://127.0.0.1:27017` to run them on MongoDB |
| `npm run build:demo` | Builds the static demo into `dist/` |
| `npm run reset-password -- user@example.com` | Sets a new random password for an account |

## Configuration

Set these as environment variables or in a `.env` file (see [`.env.example`](.env.example)).

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `HOST` | `127.0.0.1` | Use `0.0.0.0` to accept connections from other devices (default when `NODE_ENV=production`) |
| `MONGO_URI` | empty | MongoDB connection string; SQLite is used when empty |
| `DB_PATH` | `./dayschedule.db` | SQLite file |
| `DISABLE_REGISTRATION` | `false` | `true` blocks new accounts |
| `CLIENT_IP_HEADER` | empty | Header in which your proxy passes the visitor's IP, used for rate limiting |

## Hosting

| | Where | Database | What it takes |
| --- | --- | --- | --- |
| **Now** | GitHub Pages (demo only) | none, sample data in the browser | nothing, deployed after each push to `main` |
| **Now** | Your computer | SQLite | `npm start` |
| **Can be** | Render | MongoDB Atlas | connect the repository and set `MONGO_URI` |
| **Later** | Own server (VPS) | SQLite or MongoDB | Node.js, a domain and HTTPS (Caddy or Nginx) |

Step by step: [docs/hosting.md](docs/hosting.md). Open tasks: [TODO.md](TODO.md).

## Security

Passwords are hashed with scrypt and session tokens are stored only as hashes. Every calendar request is checked for membership. Requests are rate limited and origin checked, and a strict Content Security Policy is enforced. Please report vulnerabilities privately through GitHub Security Advisories.

## Architecture

Node.js, SQLite or MongoDB, frontend in plain JavaScript.

```
server.js   entry point
src/        API routes, sessions, live sync, validation
src/store/  SQLite and MongoDB
public/     interface
demo/       browser version of the API for the static demo
scripts/    maintenance commands
tests/      API, security and unit tests
```

## Author and license

[Kamil](https://github.com/kkamilll). Released under the [MIT](LICENSE) license. The bundled Schibsted Grotesk font uses the [SIL Open Font License](public/fonts/OFL.txt).
