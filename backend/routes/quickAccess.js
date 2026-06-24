// routes/quickAccess.js
const express = require("express");
const router = express.Router();
const db = require("../db/database");

router.get("/", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM quick_access ORDER BY sort_order ASC")
    .all();
  res.json(rows);
});

module.exports = router;
