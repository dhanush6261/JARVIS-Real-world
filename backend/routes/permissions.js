const crypto = require("node:crypto");
const express = require("express");
const db = require("../db/database");
const { addAuditLog } = require("../services/logger");

const CAPABILITIES = Object.freeze(["browser", "windows", "files", "external"]);
const MAX_REQUESTS = 100;
const DEFAULT_TTL_SECONDS = 300;
const MIN_TTL_SECONDS = 30;
const MAX_TTL_SECONDS = 900;
const BROWSER_TOKEN_TTL_SECONDS = 90;
const BROWSER_ACTION = "open-browser-workspace";

function expirePending(database = db, now = new Date().toISOString()) {
  const expiredRequests = database.prepare("UPDATE permission_requests SET status = 'expired' WHERE status IN ('pending', 'approved') AND expires_at <= ?").run(now).changes;
  database.prepare("UPDATE browser_approval_tokens SET status = 'expired' WHERE status = 'issued' AND expires_at <= ?").run(now);
  return expiredRequests;
}

function getRequest(id, database = db) {
  expirePending(database);
  return database.prepare("SELECT * FROM permission_requests WHERE id = ?").get(id) || null;
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function issueBrowserApprovalToken({ requestId, action, target, sessionId, database = db, now = new Date() } = {}) {
  expirePending(database, now.toISOString());
  if (action !== BROWSER_ACTION || typeof target !== "string" || !target || typeof sessionId !== "string" || !sessionId) {
    throw new Error("Invalid browser approval binding");
  }
  const request = database.prepare("SELECT * FROM permission_requests WHERE id = ?").get(requestId);
  if (!request || request.status !== "approved" || request.capability !== "browser" || request.operation !== `Browse ${target}`) {
    throw new Error("Browser permission was not approved");
  }
  const existing = database.prepare("SELECT id FROM browser_approval_tokens WHERE request_id = ?").get(requestId);
  if (existing) throw new Error("Browser permission was already used");
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Math.min(new Date(request.expires_at).getTime(), now.getTime() + BROWSER_TOKEN_TTL_SECONDS * 1000)).toISOString();
  database.prepare("INSERT INTO browser_approval_tokens (id, token_hash, request_id, action, target, session_id, status, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, 'issued', ?, ?)")
    .run(crypto.randomUUID(), hashToken(token), requestId, action, target, sessionId, now.toISOString(), expiresAt);
  return { token, expiresAt };
}

function consumeBrowserApprovalToken({ token, action, target, sessionId, database = db, now = new Date() } = {}) {
  expirePending(database, now.toISOString());
  if (typeof token !== "string" || action !== BROWSER_ACTION || typeof target !== "string" || typeof sessionId !== "string") {
    throw new Error("Invalid browser approval token");
  }
  const record = database.prepare("SELECT * FROM browser_approval_tokens WHERE token_hash = ?").get(hashToken(token));
  if (!record || record.status !== "issued" || record.action !== action || record.target !== target || record.session_id !== sessionId || record.expires_at <= now.toISOString()) {
    throw new Error("Browser approval token denied");
  }
  const request = database.prepare("SELECT status, expires_at FROM permission_requests WHERE id = ?").get(record.request_id);
  if (!request || request.status !== "approved" || request.expires_at <= now.toISOString()) {
    throw new Error("Browser permission is no longer valid");
  }
  const result = database.prepare("UPDATE browser_approval_tokens SET status = 'consumed', consumed_at = ? WHERE id = ? AND status = 'issued'").run(now.toISOString(), record.id);
  if (result.changes !== 1) throw new Error("Browser approval token was already used");
  return { requestId: record.request_id, target: record.target, sessionId: record.session_id };
}

function createPermissionsRouter({ database = db, audit = addAuditLog } = {}) {
  const router = express.Router();

  router.get("/", (_req, res) => {
    expirePending(database);
    const requests = database.prepare("SELECT * FROM permission_requests ORDER BY created_at DESC LIMIT ?").all(MAX_REQUESTS);
    res.json({ capabilities: CAPABILITIES, requests });
  });

  router.post("/requests", (req, res) => {
    const { capability, operation, expiresInSeconds = DEFAULT_TTL_SECONDS } = req.body || {};
    if (!CAPABILITIES.includes(capability)) return res.status(400).json({ error: "capability must be browser, windows, files, or external" });
    if (typeof operation !== "string" || !operation.trim() || operation.trim().length > 160) return res.status(400).json({ error: "operation must be 1-160 characters" });
    if (!Number.isInteger(expiresInSeconds) || expiresInSeconds < MIN_TTL_SECONDS || expiresInSeconds > MAX_TTL_SECONDS) {
      return res.status(400).json({ error: `expiresInSeconds must be ${MIN_TTL_SECONDS}-${MAX_TTL_SECONDS}` });
    }
    const createdAt = new Date();
    const request = {
      id: crypto.randomUUID(), capability, operation: operation.trim(), status: "pending",
      created_at: createdAt.toISOString(), expires_at: new Date(createdAt.getTime() + expiresInSeconds * 1000).toISOString(), decided_at: null,
    };
    database.prepare("INSERT INTO permission_requests (id, capability, operation, status, created_at, expires_at, decided_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(request.id, request.capability, request.operation, request.status, request.created_at, request.expires_at, request.decided_at);
    database.prepare("DELETE FROM permission_requests WHERE id NOT IN (SELECT id FROM permission_requests ORDER BY created_at DESC LIMIT ?)").run(MAX_REQUESTS);
    audit("permission.requested", { requestId: request.id, capability: request.capability });
    res.status(201).json(request);
  });

  function decide(status) {
    return (req, res) => {
      const request = getRequest(req.params.id, database);
      if (!request) return res.status(404).json({ error: "permission request not found" });
      if (request.status !== "pending") return res.status(409).json({ error: `permission request is ${request.status}` });
      const decidedAt = new Date().toISOString();
      database.prepare("UPDATE permission_requests SET status = ?, decided_at = ? WHERE id = ?").run(status, decidedAt, request.id);
      audit(`permission.${status}`, { requestId: request.id, capability: request.capability });
      res.json(getRequest(request.id, database));
    };
  }

  router.post("/requests/:id/approve", decide("approved"));
  router.post("/requests/:id/deny", decide("denied"));
  router.post("/requests/:id/revoke", (req, res) => {
    const request = getRequest(req.params.id, database);
    if (!request) return res.status(404).json({ error: "permission request not found" });
    if (request.status !== "approved") return res.status(409).json({ error: "only approved permission requests can be revoked" });
    const decidedAt = new Date().toISOString();
    database.prepare("UPDATE permission_requests SET status = 'revoked', decided_at = ? WHERE id = ?").run(decidedAt, request.id);
    database.prepare("UPDATE browser_approval_tokens SET status = 'revoked' WHERE request_id = ? AND status = 'issued'").run(request.id);
    audit("permission.revoked", { requestId: request.id, capability: request.capability });
    res.json(getRequest(request.id, database));
  });

  return router;
}

module.exports = {
  BROWSER_ACTION,
  BROWSER_TOKEN_TTL_SECONDS,
  CAPABILITIES,
  consumeBrowserApprovalToken,
  createPermissionsRouter,
  expirePending,
  getRequest,
  issueBrowserApprovalToken,
};
