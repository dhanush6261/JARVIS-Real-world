// server.js
require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");

const db = require("./db/database"); // ensures schema + seed run on boot
const { addLog } = require("./services/logger");

const statusRoute = require("./routes/status");
const commandsRoute = require("./routes/commands");
const logsRoute = require("./routes/logs");
const modulesRoute = require("./routes/modules");
const quickAccessRoute = require("./routes/quickAccess");
const weatherRoute = require("./routes/weather");
const settingsRoute = require("./routes/settings");

const app = express();
const PORT = process.env.PORT || 3000;
const FRONTEND_DIR = path.join(__dirname, "..", "frontend");

app.use(cors());
app.use(express.json());

app.use("/api/status", statusRoute);
app.use("/api/commands", commandsRoute);
app.use("/api/logs", logsRoute);
app.use("/api/modules", modulesRoute);
app.use("/api/quick-access", quickAccessRoute);
app.use("/api/weather", weatherRoute);
app.use("/api/settings", settingsRoute);

app.get("/api/health", (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// Serve the static frontend (index.html, css, js) from the same server so the
// whole app is a single `npm start` away from running.
app.use(express.static(FRONTEND_DIR));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

app.use((req, res) => res.status(404).json({ error: "Not found" }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`[jarvis] backend listening on http://localhost:${PORT}`);
  addLog("Server restarted", "system");

  // Occasional ambient log lines so the LISTENING.../AWAITING COMMAND feel of
  // the original dashboard still shows up even with nobody clicking anything.
  const ambientLines = ["Listening...", "Awaiting command", "All systems nominal"];
  setInterval(() => {
    const line = ambientLines[Math.floor(Math.random() * ambientLines.length)];
    addLog(line, "system");
  }, 45000);
});
