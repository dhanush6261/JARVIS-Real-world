// routes/commands.js
const express = require("express");
const router = express.Router();
const db = require("../db/database");
const { addLog, addAuditLog } = require("../services/logger");

router.get("/", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM commands ORDER BY sort_order ASC")
    .all();
  res.json(rows);
});

// "Run" a command. There's no real OS execution here (this is a UI dashboard,
// not a remote-shell tool) - running a command marks it as executed and drops
// a log line, which is what drives the live JARVIS LOGS panel and last-run
// timestamp in the System Commands list.
router.post("/:id/run", (req, res) => {
  const id = Number(req.params.id);
  const cmd = db.prepare("SELECT * FROM commands WHERE id = ?").get(id);
  if (!cmd) return res.status(404).json({ error: "Command not found" });

  const now = new Date().toISOString();
  db.prepare("UPDATE commands SET last_run_at = ? WHERE id = ?").run(now, id);

  const entry = addLog(`${cmd.name} executed`, "command");
  addAuditLog("command.requested", { commandId: id, commandName: cmd.name });
  res.json({ command: { ...cmd, last_run_at: now }, log: entry });
});

module.exports = router;
