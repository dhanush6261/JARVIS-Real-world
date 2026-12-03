// server.js
require("dotenv").config();
const path = require("path");
const express = require("express");

const db = require("./db/database"); // ensures schema + seed run on boot
const { addLog } = require("./services/logger");

const statusRoute = require("./routes/status");
const commandsRoute = require("./routes/commands");
const logsRoute = require("./routes/logs");
const modulesRoute = require("./routes/modules");
const quickAccessRoute = require("./routes/quickAccess");
const weatherRoute = require("./routes/weather");
const settingsRoute = require("./routes/settings");
const auditRoute = require("./routes/audit");
const { createMemoryRouter } = require("./routes/memory");
const { createProvidersRouter } = require("./routes/providers");
const { createChatRouter } = require("./routes/chat");
const { createPerformanceRouter } = require("./routes/performance");
const { createTasksRouter } = require("./routes/tasks");
const { createPermissionsRouter } = require("./routes/permissions");

const PORT = process.env.PORT || 3000;
const HOST = "127.0.0.1";
const FRONTEND_DIR = path.join(__dirname, "..", "frontend");

function isLoopbackRequest(req) {
  const address = req.socket.remoteAddress;
  return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}

function setSecurityHeaders(req, res, next) {
  res.set({
    "Content-Security-Policy": [
      "default-src 'self'",
      "connect-src 'self' https://api.open-meteo.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data:",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    ].join("; "),
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
  });
  next();
}

function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(setSecurityHeaders);
  app.use((req, res, next) => {
    if (!isLoopbackRequest(req)) {
      return res.status(403).json({ error: "local requests only" });
    }
    next();
  });
  app.use(express.json({ limit: "32kb" }));

  app.use("/api/status", statusRoute);
  app.use("/api/commands", commandsRoute);
  app.use("/api/logs", logsRoute);
  app.use("/api/modules", modulesRoute);
  app.use("/api/quick-access", quickAccessRoute);
  app.use("/api/weather", weatherRoute);
  app.use("/api/settings", settingsRoute);
  app.use("/api/audit", auditRoute);
  app.use("/api/memory", createMemoryRouter());
  app.use("/api/providers", createProvidersRouter());
  app.use("/api/performance", createPerformanceRouter());
  app.use("/api/chat", createChatRouter());
  app.use("/api/tasks", createTasksRouter());
  app.use("/api/permissions", createPermissionsRouter());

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
    if (err.type === "entity.too.large") {
      return res.status(413).json({ error: "request body too large" });
    }
    if (err instanceof SyntaxError && "body" in err) {
      return res.status(400).json({ error: "invalid JSON" });
    }
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}

function startServer({ port = PORT, host = HOST, ambientLogs = true } = {}) {
  const server = createApp().listen(port, host, () => {
    const address = server.address();
    const activePort = typeof address === "object" && address ? address.port : port;
    console.log(`[jarvis] backend listening on http://${host}:${activePort}`);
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
