// routes/status.js
const express = require("express");
const router = express.Router();
const { getFullStatus } = require("../services/systemStats");

router.get("/", async (req, res) => {
  res.json(await getFullStatus());
});

module.exports = router;
