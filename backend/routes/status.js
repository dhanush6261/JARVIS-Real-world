// routes/status.js
const express = require("express");
const router = express.Router();
const { getFullStatus } = require("../services/systemStats");

router.get("/", async (req, res) => {
  try {
    res.json(await getFullStatus());
  } catch (error) {
    res.status(503).json({ error: "system status unavailable" });
  }
});

module.exports = router;
