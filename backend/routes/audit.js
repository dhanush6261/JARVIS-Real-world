const express = require("express");
const router = express.Router();
const db = require("../db/database");

router.get("/", (req, res) => {
  const requestedLimit = Number(req.query.limit);
  const limit = Number.isInteger(requestedLimit) ? Math.max(1, Math.min(requestedLimit, 200)) : 50;
  const rows = db.prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?").all(limit);
  res.json(rows.map((row) => ({ ...row, details: JSON.parse(row.details) })).reverse());
});

module.exports = router;
