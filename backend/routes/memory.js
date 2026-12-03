const express = require("express");
const db = require("../db/database");
const { addAuditLog } = require("../services/logger");

const MAX_CONTENT_LENGTH = 1000;
const MAX_PER_SCOPE = 100;
const SHORT_TERM_TTL_MS = 24 * 60 * 60 * 1000;
const SETTING_KEY = "memory_enabled";

function isEnabled(database) {
  return database.prepare("SELECT value FROM settings WHERE key = ?").get(SETTING_KEY)?.value === "true";
}

function setEnabled(database, enabled) {
  database.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(SETTING_KEY, String(enabled));
}

function removeExpired(database, now = new Date().toISOString()) {
  database.prepare("DELETE FROM memories WHERE expires_at IS NOT NULL AND expires_at <= ?").run(now);
}

function list(database, scope) {
  removeExpired(database);
  const query = scope
    ? database.prepare("SELECT id, scope, content, created_at, expires_at FROM memories WHERE scope = ? ORDER BY id DESC LIMIT ?")
    : database.prepare("SELECT id, scope, content, created_at, expires_at FROM memories ORDER BY id DESC LIMIT ?");
  const rows = scope ? query.all(scope, MAX_PER_SCOPE) : query.all(MAX_PER_SCOPE * 2);
  return rows.reverse();
}

function createMemoryRouter({ database = db, audit = addAuditLog } = {}) {
  const router = express.Router();

  router.get("/", (_req, res) => res.json({ enabled: isEnabled(database), entries: list(database) }));

  router.put("/settings", (req, res) => {
    const enabled = req.body?.enabled;
    if (typeof enabled !== "boolean") return res.status(400).json({ error: "enabled must be a boolean" });
    setEnabled(database, enabled);
    audit("memory.consent_updated", { enabled });
    res.json({ enabled });
  });

  router.post("/", (req, res) => {
    if (!isEnabled(database)) return res.status(403).json({ error: "memory is disabled" });
    const { content, scope = "short_term" } = req.body || {};
    if (!['short_term', 'persistent'].includes(scope)) return res.status(400).json({ error: "invalid memory scope" });
    if (typeof content !== "string" || !content.trim() || content.trim().length > MAX_CONTENT_LENGTH) {
      return res.status(400).json({ error: `content must be 1-${MAX_CONTENT_LENGTH} characters` });
    }
    const createdAt = new Date().toISOString();
    const expiresAt = scope === "short_term" ? new Date(Date.now() + SHORT_TERM_TTL_MS).toISOString() : null;
    const result = database.prepare("INSERT INTO memories (scope, content, created_at, expires_at) VALUES (?, ?, ?, ?)")
      .run(scope, content.trim(), createdAt, expiresAt);
    database.prepare("DELETE FROM memories WHERE scope = ? AND id NOT IN (SELECT id FROM memories WHERE scope = ? ORDER BY id DESC LIMIT ?)")
      .run(scope, scope, MAX_PER_SCOPE);
    audit("memory.created", { scope, id: Number(result.lastInsertRowid) });
    res.status(201).json({ id: Number(result.lastInsertRowid), scope, created_at: createdAt, expires_at: expiresAt });
  });

  router.get("/export", (_req, res) => {
    const entries = list(database);
    audit("memory.exported", { count: entries.length });
    res.set("Content-Disposition", "attachment; filename=jarvis-memory-export.json");
    res.json({ version: 1, exportedAt: new Date().toISOString(), enabled: isEnabled(database), entries });
  });

  router.delete("/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "invalid memory id" });
    const removed = database.prepare("DELETE FROM memories WHERE id = ?").run(id).changes;
    if (!removed) return res.status(404).json({ error: "memory not found" });
    audit("memory.deleted", { id });
    res.status(204).end();
  });

  router.delete("/", (_req, res) => {
    const count = database.prepare("SELECT COUNT(*) AS count FROM memories").get().count;
    database.prepare("DELETE FROM memories").run();
    audit("memory.cleared", { count });
    res.status(204).end();
  });
  return router;
}

module.exports = { createMemoryRouter, isEnabled, MAX_CONTENT_LENGTH };
