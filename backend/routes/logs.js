// routes/logs.js
const express = require("express");
const router = express.Router();
const db = require("../db/database");
const { addLog } = require("../services/logger");
const { subscribe } = require("../services/eventBus");

router.get("/", (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 200);
  const rows = db
    .prepare("SELECT * FROM logs ORDER BY id DESC LIMIT ?")
    .all(limit);
  res.json(rows.reverse());
});

router.post("/", (req, res) => {
  const { message, source } = req.body || {};
  if (!message || typeof message !== "string") {
    return res.status(400).json({ error: "message is required" });
  }
  const entry = addLog(message.slice(0, 300), source || "client");
  res.status(201).json(entry);
});

// Server-Sent Events stream: the frontend opens this once and receives a
// `data: {...}` line every time a new log is created anywhere in the app.
router.get("/stream", (req, res) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.write(`data: ${JSON.stringify({ type: "connected" })}\n\n`);
  subscribe(res);
});

module.exports = router;
