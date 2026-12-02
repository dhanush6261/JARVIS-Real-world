# J.A.R.V.I.S. — Full-Stack AI HUD Dashboard

A cinematic JARVIS-style AI command dashboard built with  
**Node.js + Express** backend · **SQLite** database (via Node's built-in `node:sqlite`) · **Vanilla JS + CSS** frontend.

It can now also run as a local Windows desktop shell. The Electron renderer is sandboxed, has context isolation enabled, receives no Node.js access, and cannot open external windows or grant browser permissions. Its IPC API exposes only `window.jarvisDesktop.getAppInfo()`; microphone consent remains a dedicated follow-up task.

---  local ollama interface

## Quick Start

```bash
# 1. Clone / unzip the project
cd JARVIS-Real-world/backend

# 2. Install backend dependencies (no native addons – installs in seconds)
npm install

# 3. Start the server  (creates & seeds the SQLite DB automatically)
npm start
# → http://localhost:3000
```

Open **http://localhost:3000** in your browser. That's it.

### Desktop shell (T04)

```bash
# From the repository root, after installing the root development dependency
npm install
npm start
```

The desktop shell starts the backend at `127.0.0.1:3000` and loads the existing HUD locally. Set `JARVIS_PORT` to use another loopback port.

### Local AI provider (T08)

JARVIS checks only the local Ollama endpoint (`http://127.0.0.1:11434` by default) and does not download or load any model during startup. `GET /api/providers/status` reports whether Ollama is available and which installed models it can see. Cloud AI is disabled by default and remains unavailable in this MVP stage.

### Streaming local chat (T09)

`POST /api/chat/stream` streams one selected local Ollama model over server-sent events. Requests require a bounded message list and a caller-provided `requestId`; `POST /api/chat/:requestId/cancel` aborts an active stream. The gateway never downloads models and returns a clear local-only error if Ollama is unavailable.

### Performance modes (T10)

`GET /api/performance` reports the active local resource policy and `PUT /api/performance` selects `eco`, `standard`, or `cloud-assisted`. JARVIS checks actual total/free RAM and the exact byte size reported by Ollama for the requested installed model before starting it; it never trusts the model name alone. Selecting Cloud-Assisted does not enable a cloud provider or transmit data: cloud remains disabled until a future explicit provider setup task.

---

## Project Structure

```
jarvis-fullstack/
├── backend/
│   ├── db/
│   │   └── database.js        # Node:sqlite wrapper, schema, seed data
│   ├── routes/
│   │   ├── commands.js        # GET/POST system commands
│   │   ├── logs.js            # GET/POST logs + SSE stream
│   │   ├── modules.js         # GET / toggle active modules
│   │   ├── quickAccess.js     # GET quick-access links
│   │   ├── settings.js        # GET/PUT user settings
│   │   ├── status.js          # GET live system status
│   │   └── weather.js         # GET weather (Open-Meteo, 15-min cache)
│   ├── services/
│   │   ├── eventBus.js        # SSE broadcaster (push logs to all clients)
│   │   ├── logger.js          # Write log to DB + broadcast via SSE
│   │   └── systemStats.js     # Real OS statistics; unsupported sensors return null
│   ├── .env.example
│   ├── package.json
│   └── server.js              # Express app entry point
│
└── frontend/
    ├── css/
    │   └── style.css          # Full HUD stylesheet
    ├── js/
    │   └── app.js             # API client, reactor SVG, live clock, SSE
    └── index.html             # Dashboard shell + SVG icon sprite
```

---

## REST API

All endpoints are at `http://localhost:3000/api/`

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Server liveness check |
| GET | `/api/status` | Live CPU, RAM, disk, battery, temp |
| GET | `/api/settings` | User name, city, coordinates |
| PUT | `/api/settings` | Update any setting key |
| GET | `/api/commands` | List system commands |
| POST | `/api/commands/:id/run` | Execute a command (logs + timestamp) |
| GET | `/api/modules` | List active/inactive modules |
| POST | `/api/modules/:id/toggle` | Toggle a module on/off |
| GET | `/api/quick-access` | List quick-access shortcuts |
| GET | `/api/logs?limit=N` | Fetch recent log entries |
| POST | `/api/logs` | Add a log entry `{ message, source }` |
| GET | `/api/logs/stream` | **SSE** — live stream of new log events |
| GET | `/api/weather` | Current weather, cached 15 min (Open-Meteo) |

---

## Database Schema

SQLite file: `backend/db/jarvis.sqlite` (auto-created on first run)

| Table | Purpose |
|-------|---------|
| `settings` | Key-value store (user_name, city, lat/lon) |
| `system_status` | Legacy status table retained for compatibility; current HUD uses OS readings |
| `commands` | System command list + last-run timestamp |
| `modules` | Active module registry |
| `quick_access` | Shortcut links |
| `logs` | Timestamped event log |
| `weather_cache` | Last fetched weather reading |

---

## Customisation

**Change user name / city**
```bash
curl -X PUT http://localhost:3000/api/settings \
  -H "Content-Type: application/json" \
  -d '{"user_name":"Tony","city":"Mumbai","country_code":"IN","latitude":"19.076","longitude":"72.877"}'
```

**Change port**  
Copy `.env.example` to `.env` and set `PORT=4000`.

**Weather**  
Uses [Open-Meteo](https://open-meteo.com) — free, no API key required. Results cached 15 minutes in SQLite to avoid hammering the API on every poll.

**Node version requirement**  
Node ≥ 22.5.0 (uses the built-in `node:sqlite` module — no `better-sqlite3` or native compilation needed).

---

## How It Works

| Feature | Mechanism |
|---------|-----------|
| Live system stats | `/api/status` polled every 3 s; unsupported sensors are reported as unavailable |
| Live log panel | SSE at `/api/logs/stream`; browser keeps one persistent connection |
| Module toggling | Click → POST → DB update → SSE log line pushed to all clients |
| Reactor rings | SVG generated by JS on page load; CSS `@keyframes` drive rotation |
| Waveform | 88 radial SVG lines around an ellipse, each with random animation timing |
| Arc Reactor core | Multi-layer CSS animation: outer ring, tick ring, two segment rings, pulsing core |

---

## Local security baseline

The backend binds to `127.0.0.1` by default and rejects non-loopback requests. The dashboard is served at the same origin, so permissive CORS is intentionally not enabled. Input bodies and settings are size/range checked; browser, microphone, Windows automation, and cloud-AI permissions remain separate future controls.

See [the MVP threat model](docs/threat-model.md) for the permission matrix and follow-up controls.
