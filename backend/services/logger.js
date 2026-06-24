// services/logger.js
const db = require("../db/database");
const { broadcast } = require("./eventBus");

const insertStmt = db.prepare(
  "INSERT INTO logs (message, source, created_at) VALUES (?, ?, ?)"
);

function addLog(message, source = "system") {
  const created_at = new Date().toISOString();
  const info = insertStmt.run(message, source, created_at);
  const entry = { id: Number(info.lastInsertRowid), message, source, created_at };
  broadcast({ type: "log", entry });
  return entry;
}

module.exports = { addLog };
