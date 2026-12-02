const path = require("path");
const { once } = require("node:events");
const { app, BrowserWindow, session } = require("electron");
const { startServer } = require("../backend/server");
const { LOCAL_DASHBOARD_ORIGIN, isAllowedNavigation } = require("./security");

let mainWindow;
let backendServer;

function getPort() {
  const configured = Number(process.env.JARVIS_PORT || 3000);
  return Number.isInteger(configured) && configured > 0 && configured <= 65535 ? configured : 3000;
}

function createWindow(port) {
  const dashboardUrl = `${LOCAL_DASHBOARD_ORIGIN}:${port}`;
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: "#07111d",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      enableBlinkFeatures: "",
      backgroundThrottling: true,
    },
  });

  mainWindow.removeMenu();
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedNavigation(url, port)) event.preventDefault();
  });
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.loadURL(dashboardUrl);
}

async function startBackend(port) {
  backendServer = startServer({ port, host: "127.0.0.1", ambientLogs: true });
  const [error] = await Promise.race([
    once(backendServer, "listening").then(() => [null]),
    once(backendServer, "error"),
  ]);
  if (error) throw error;
}

function denyRendererPermissions() {
  const deny = (_webContents, _permission, callback) => callback(false);
  session.defaultSession.setPermissionRequestHandler(deny);
  session.defaultSession.setPermissionCheckHandler(() => false);
}

app.whenReady().then(async () => {
  denyRendererPermissions();
  const port = getPort();
  await startBackend(port);
  createWindow(port);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(port);
  });
}).catch((error) => {
  console.error("[jarvis] desktop startup failed", error);
  app.exit(1);
});

app.on("window-all-closed", () => app.quit());

app.on("before-quit", () => {
  if (backendServer?.listening) backendServer.close();
});
