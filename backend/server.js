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

const PORT = process.env.PORT || 3000;
const FRONTEND_DIR = path.join(__dirname, "..", "frontend");

function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "32kb" }));

  app.use("/api/status", statusRoute);
  app.use("/api/commands", commandsRoute);
  app.use("/api/logs", logsRoute);
  app.use("/api/modules", modulesRoute);
  app.use("/api/quick-access", quickAccessRoute);
  app.use("/api/weather", weatherRoute);
  app.use("/api/settings", settingsRoute);

  app.get("/api/health", (req, res) => {
    res.json({ ok: true, service: "jarvis-backend", time: new Date().toISOString() });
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

  return app;
}

function startServer({ port = PORT, ambientLogs = true } = {}) {
  const server = createApp().listen(port, () => {
    const address = server.address();
    const activePort = typeof address === "object" && address ? address.port : port;
    console.log(`[jarvis] backend listening on http://localhost:${activePort}`);
    addLog("Server restarted", "system");
  });

  if (ambientLogs) {
    // Occasional ambient log lines keep the original dashboard feel without
    // affecting test runs.
    const ambientLines = ["Listening...", "Awaiting command", "All systems nominal"];
    const interval = setInterval(() => {
      const line = ambientLines[Math.floor(Math.random() * ambientLines.length)];
      addLog(line, "system");
    }, 45000);
    server.on("close", () => clearInterval(interval));
  }

  return server;
}

if (require.main === module) startServer();

module.exports = { createApp, startServer };
