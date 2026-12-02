// services/logger.js
const db = require("../db/database");
const { broadcast } = require("./eventBus");

const insertStmt = db.prepare(
  "INSERT INTO logs (message, source, created_at) VALUES (?, ?, ?)"
);
const auditInsertStmt = db.prepare(
  "INSERT INTO audit_logs (action, details, created_at) VALUES (?, ?, ?)"
);
const AUDIT_RETENTION = Math.max(50, Math.min(Number(process.env.JARVIS_AUDIT_RETENTION) || 500, 5000));

function redact(value, key = "") {
  if (/(secret|token|password|api[_-]?key|authorization|cookie)/i.test(key)) return "[REDACTED]";
  if (typeof value === "string") {
    return value
      .replace(/Bearer\s+[^\s]+/gi, "Bearer [REDACTED]")
      .replace(/(sk-[A-Za-z0-9_-]{8,})/g, "[REDACTED]");
  }
  if (Array.isArray(value)) return value.map((item) => redact(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, redact(item, name)]));
  }
  return value;
}

function addLog(message, source = "system") {
  const created_at = new Date().toISOString();
  const info = insertStmt.run(message, source, created_at);
  const entry = { id: Number(info.lastInsertRowid), message, source, created_at };
  broadcast({ type: "log", entry });
  return entry;
}

function addAuditLog(action, details = {}) {
  const created_at = new Date().toISOString();
  const safeDetails = JSON.stringify(redact(details)).slice(0, 2048);
  const info = auditInsertStmt.run(String(action).slice(0, 80), safeDetails, created_at);
  db.prepare(
    "DELETE FROM audit_logs WHERE id NOT IN (SELECT id FROM audit_logs ORDER BY id DESC LIMIT ?)"
  ).run(AUDIT_RETENTION);
  return { id: Number(info.lastInsertRowid), action, details: JSON.parse(safeDetails), created_at };
}

module.exports = { addLog, addAuditLog, redact };
