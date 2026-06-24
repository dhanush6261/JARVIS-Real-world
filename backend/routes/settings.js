// routes/settings.js
const express = require("express");
const router = express.Router();
const db = require("../db/database");

const PUBLIC_KEYS = ["user_name", "city", "country_code", "latitude", "longitude"];

router.get("/", (req, res) => {
  const rows = db
    .prepare(
      `SELECT key, value FROM settings WHERE key IN (${PUBLIC_KEYS.map(() => "?").join(",")})`
    )
    .all(...PUBLIC_KEYS);
  const out = {};
  rows.forEach((r) => (out[r.key] = r.value));
  res.json(out);
});

router.put("/", (req, res) => {
  const updates = req.body || {};
  const upsert = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  for (const key of PUBLIC_KEYS) {
    if (Object.prototype.hasOwnProperty.call(updates, key)) {
      upsert.run(key, String(updates[key]));
    }
  }
  const rows = db
    .prepare(
      `SELECT key, value FROM settings WHERE key IN (${PUBLIC_KEYS.map(() => "?").join(",")})`
    )
    .all(...PUBLIC_KEYS);
  const out = {};
  rows.forEach((r) => (out[r.key] = r.value));
  res.json(out);
});

module.exports = router;
