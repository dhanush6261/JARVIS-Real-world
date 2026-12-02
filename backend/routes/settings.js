// routes/settings.js
const express = require("express");
const router = express.Router();
const db = require("../db/database");
const { addAuditLog } = require("../services/logger");

const PUBLIC_KEYS = ["user_name", "city", "country_code", "latitude", "longitude"];

function validateUpdates(updates) {
  if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
    return "settings must be an object";
  }

  if ("user_name" in updates && (typeof updates.user_name !== "string" || updates.user_name.trim().length > 80)) {
    return "user_name must be a string up to 80 characters";
  }
  if ("city" in updates && (typeof updates.city !== "string" || updates.city.trim().length > 100)) {
    return "city must be a string up to 100 characters";
  }
  if ("country_code" in updates && (typeof updates.country_code !== "string" || !/^[A-Za-z]{2}$/.test(updates.country_code))) {
    return "country_code must be a two-letter code";
  }

  for (const [key, min, max] of [["latitude", -90, 90], ["longitude", -180, 180]]) {
    if (key in updates) {
      const value = Number(updates[key]);
      if (!Number.isFinite(value) || value < min || value > max) {
        return `${key} must be between ${min} and ${max}`;
      }
    }
  }

  return null;
}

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
  const validationError = validateUpdates(updates);
  if (validationError) return res.status(400).json({ error: validationError });
  const upsert = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  for (const key of PUBLIC_KEYS) {
    if (Object.prototype.hasOwnProperty.call(updates, key)) {
      const value = key === "country_code" ? updates[key].toUpperCase() : String(updates[key]).trim();
      upsert.run(key, value);
    }
  }
  addAuditLog("settings.updated", { keys: PUBLIC_KEYS.filter((key) => key in updates) });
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
