// routes/modules.js
const express = require("express");
const router = express.Router();
const db = require("../db/database");
const { addLog, addAuditLog } = require("../services/logger");

router.get("/", (req, res) => {
  const rows = db.prepare("SELECT * FROM modules ORDER BY sort_order ASC").all();
  res.json(rows.map((r) => ({ ...r, active: !!r.active })));
});

router.post("/:id/toggle", (req, res) => {
  const id = Number(req.params.id);
  const mod = db.prepare("SELECT * FROM modules WHERE id = ?").get(id);
  if (!mod) return res.status(404).json({ error: "Module not found" });

  const nextActive = mod.active ? 0 : 1;
  db.prepare("UPDATE modules SET active = ? WHERE id = ?").run(nextActive, id);
  addLog(`${mod.name} module ${nextActive ? "activated" : "deactivated"}`, "module");
  addAuditLog("module.toggled", { moduleId: id, active: Boolean(nextActive) });

  res.json({ ...mod, active: !!nextActive });
});

module.exports = router;
