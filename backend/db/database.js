// db/database.js
// -----------------------------------------------------------------------------
// SQLite layer for the JARVIS dashboard, built on Node's native `node:sqlite`
// module (available unflagged from Node 22.5+, ships with Node itself so there
// is no native addon to compile and no extra dependency to install).
// -----------------------------------------------------------------------------
const path = require("path");
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");

const DB_PATH = path.join(__dirname, "jarvis.sqlite");
const dbExisted = fs.existsSync(DB_PATH);

const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

// ----------------------------- schema ---------------------------------------
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS system_status (
    id          INTEGER PRIMARY KEY CHECK (id = 1),
    disk_pct    INTEGER NOT NULL DEFAULT 27,
    battery_pct INTEGER NOT NULL DEFAULT 93,
    temp_c      INTEGER NOT NULL DEFAULT 41,
    power_pct   INTEGER NOT NULL DEFAULT 100,
    updated_at  TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS commands (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    icon        TEXT NOT NULL,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    last_run_at TEXT
  );

  CREATE TABLE IF NOT EXISTS modules (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    icon        TEXT NOT NULL,
    active      INTEGER NOT NULL DEFAULT 1,
    sort_order  INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS quick_access (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    icon        TEXT NOT NULL,
    url         TEXT NOT NULL,
    sort_order  INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS logs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    message    TEXT NOT NULL,
    source     TEXT NOT NULL DEFAULT 'system',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    action      TEXT NOT NULL,
    details     TEXT NOT NULL,
    created_at  TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS memories (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    scope       TEXT NOT NULL CHECK (scope IN ('short_term', 'persistent')),
    content     TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    expires_at  TEXT
  );

  CREATE TABLE IF NOT EXISTS task_plans (
    id             TEXT PRIMARY KEY,
    title          TEXT NOT NULL,
    status         TEXT NOT NULL CHECK (status IN ('draft', 'running', 'completed', 'cancelled', 'failed')),
    created_at     TEXT NOT NULL,
    started_at     TEXT,
    completed_at   TEXT,
    failure_reason TEXT
  );

  CREATE TABLE IF NOT EXISTS task_steps (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id      TEXT NOT NULL,
    step_index   INTEGER NOT NULL,
    type         TEXT NOT NULL CHECK (type IN ('log', 'delay')),
    payload      TEXT NOT NULL,
    status       TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'cancelled', 'failed')),
    started_at   TEXT,
    completed_at TEXT,
    FOREIGN KEY (plan_id) REFERENCES task_plans(id) ON DELETE CASCADE,
    UNIQUE (plan_id, step_index)
  );

  CREATE TABLE IF NOT EXISTS permission_requests (
    id           TEXT PRIMARY KEY,
    capability   TEXT NOT NULL CHECK (capability IN ('browser', 'windows', 'files', 'external')),
    operation    TEXT NOT NULL,
    status       TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'denied', 'revoked', 'expired')),
    created_at   TEXT NOT NULL,
    expires_at   TEXT NOT NULL,
    decided_at   TEXT
  );

  CREATE TABLE IF NOT EXISTS browser_approval_tokens (
    id           TEXT PRIMARY KEY,
    token_hash   TEXT NOT NULL UNIQUE,
    request_id   TEXT NOT NULL UNIQUE,
    action       TEXT NOT NULL,
    target       TEXT NOT NULL,
    session_id   TEXT NOT NULL,
    status       TEXT NOT NULL CHECK (status IN ('issued', 'consumed', 'revoked', 'expired')),
    issued_at    TEXT NOT NULL,
    expires_at   TEXT NOT NULL,
    consumed_at  TEXT,
    FOREIGN KEY (request_id) REFERENCES permission_requests(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS weather_cache (
    id          INTEGER PRIMARY KEY CHECK (id = 1),
    temp_c      REAL,
    description TEXT,
    location    TEXT,
    fetched_at  TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_logs_created_at ON logs (created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_memories_scope_created_at ON memories (scope, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_task_plans_created_at ON task_plans (created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_task_steps_plan_index ON task_steps (plan_id, step_index ASC);
  CREATE INDEX IF NOT EXISTS idx_permission_requests_created_at ON permission_requests (created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_browser_approval_tokens_session ON browser_approval_tokens (session_id, status);
`);

// ----------------------------- seed data ------------------------------------
function seed() {
  const now = new Date().toISOString();

  const settingDefaults = {
    user_name: "Dhanush",
    city: "Visakhapatnam",
    country_code: "IN",
    latitude: "17.6868",
    longitude: "83.2185",
    memory_enabled: "false",
  };
  const upsertSetting = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING"
  );
  for (const [key, value] of Object.entries(settingDefaults)) {
    upsertSetting.run(key, value);
  }

  const statusCount = db.prepare("SELECT COUNT(*) AS n FROM system_status").get().n;
  if (statusCount === 0) {
    db.prepare(
      `INSERT INTO system_status (id, disk_pct, battery_pct, temp_c, power_pct, updated_at)
       VALUES (1, 27, 93, 41, 100, ?)`
    ).run(now);
  }

  const commandCount = db.prepare("SELECT COUNT(*) AS n FROM commands").get().n;
  if (commandCount === 0) {
    const insertCmd = db.prepare(
      "INSERT INTO commands (name, icon, sort_order) VALUES (?, ?, ?)"
    );
    const seedCommands = [
      ["System Scan", "cpu"],
      ["Voice Recognition", "mic"],
      ["Open Applications", "grid"],
      ["Control Panel", "sliders"],
      ["Network Status", "wifi"],
      ["Tech Diagnostics", "pulse"],
      ["AI Configuration", "bot"],
    ];
    seedCommands.forEach(([name, icon], i) => insertCmd.run(name, icon, i));
  }

  const moduleCount = db.prepare("SELECT COUNT(*) AS n FROM modules").get().n;
  if (moduleCount === 0) {
    const insertMod = db.prepare(
      "INSERT INTO modules (name, icon, active, sort_order) VALUES (?, ?, 1, ?)"
    );
    const seedModules = [
      ["VOICE", "mic"],
      ["HUD", "hud"],
      ["NET", "wifi"],
      ["DIAG", "pulse"],
      ["AI CORE", "bot"],
    ];
    seedModules.forEach(([name, icon], i) => insertMod.run(name, icon, i));
  }

  const qaCount = db.prepare("SELECT COUNT(*) AS n FROM quick_access").get().n;
  if (qaCount === 0) {
    const insertQa = db.prepare(
      "INSERT INTO quick_access (name, icon, url, sort_order) VALUES (?, ?, ?, ?)"
    );
    const seedQa = [
      ["YOUTUBE", "play", "https://youtube.com"],
      ["GOOGLE", "search", "https://google.com"],
      ["GMAIL", "mail", "https://mail.google.com"],
      ["MAPS", "pin", "https://maps.google.com"],
      ["NOTES", "notes", "https://keep.google.com"],
    ];
    seedQa.forEach(([name, icon, url], i) => insertQa.run(name, icon, url, i));
  }

  const logCount = db.prepare("SELECT COUNT(*) AS n FROM logs").get().n;
  if (logCount === 0) {
    const insertLog = db.prepare(
      "INSERT INTO logs (message, source, created_at) VALUES (?, 'system', ?)"
    );
    ["System Booted", "All Systems Online", "Voice Module Active", "HUD Interface Online"].forEach(
      (msg) => insertLog.run(msg, new Date().toISOString())
    );
  }
}

seed();

if (!dbExisted) {
  console.log(`[db] created new database at ${DB_PATH} and seeded default data`);
}

module.exports = db;
