const express = require("express");
const db = require("../db/database");
const { addAuditLog } = require("../services/logger");
const { DEFAULT_MODE, PERFORMANCE_MODES, getMode } = require("../services/performanceModes");
const { getFullStatus } = require("../services/systemStats");

const SETTING_KEY = "performance_mode";

function readMode(database = db) {
  const saved = database.prepare("SELECT value FROM settings WHERE key = ?").get(SETTING_KEY)?.value;
  return getMode(saved).id;
}

function writeMode(mode, database = db) {
  database.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(SETTING_KEY, mode);
}

function createPerformanceRouter({ database = db, statusLoader = getFullStatus } = {}) {
  const router = express.Router();

  router.get("/", async (_req, res, next) => {
    try {
      const mode = readMode(database);
      const status = await statusLoader();
      res.json({ mode, policy: getMode(mode), resources: {
        ramPercent: status.ram,
        totalRamBytes: status.ramTotalBytes,
        freeRamBytes: status.ramFreeBytes,
      } });
    } catch (error) {
      next(error);
    }
  });

  router.put("/", (req, res) => {
    const mode = req.body?.mode;
    if (typeof mode !== "string" || !Object.prototype.hasOwnProperty.call(PERFORMANCE_MODES, mode)) {
      return res.status(400).json({ error: "mode must be eco, standard, or cloud-assisted" });
    }
    writeMode(mode, database);
    addAuditLog("performance_mode.updated", { mode, cloudEnabled: false });
    return res.json({ mode, policy: getMode(mode) });
  });

  return router;
}

module.exports = { DEFAULT_MODE, SETTING_KEY, createPerformanceRouter, readMode, writeMode };
