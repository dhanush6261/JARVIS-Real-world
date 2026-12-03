const path = require("path");
const { once } = require("node:events");
const { app, BrowserView, BrowserWindow, ipcMain, session, shell } = require("electron");
const { startServer } = require("../backend/server");
const { IPC_CHANNELS, createAppInfo } = require("./ipc");
const { LOCAL_DASHBOARD_ORIGIN, isAllowedNavigation } = require("./security");
const {
  BROWSER_ACTION,
  consumeBrowserApprovalToken,
  issueBrowserApprovalToken,
} = require("../backend/routes/permissions");
const {
  canonicalizeWorkspaceTarget,
  createBrowserSessionId,
  createEphemeralPartition,
  isApprovedWorkspaceTarget,
  isAllowedWorkspaceUrl,
  shouldBlockBrowserRequest,
} = require("./browserSecurity");

let mainWindow;
let backendServer;
let voiceConsentEnabled = false;
let browserWorkspace;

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
  mainWindow.on("resize", resizeBrowserWorkspace);
}

function resizeBrowserWorkspace() {
  if (!browserWorkspace || !mainWindow) return;
  const [width, height] = mainWindow.getContentSize();
  browserWorkspace.view.setBounds({ x: 14, y: 58, width: Math.max(1, width - 28), height: Math.max(1, height - 72) });
}

function closeBrowserWorkspace() {
  if (!browserWorkspace || !mainWindow) return;
  const workspace = browserWorkspace;
  browserWorkspace = undefined;
  mainWindow.removeBrowserView(workspace.view);
  workspace.view.webContents.close();
  void Promise.allSettled([
    workspace.session.clearStorageData(),
    workspace.session.clearCache(),
  ]);
}

async function startBackend(port) {
  backendServer = startServer({ port, host: "127.0.0.1", ambientLogs: true });
  const [error] = await Promise.race([
    once(backendServer, "listening").then(() => [null]),
    once(backendServer, "error"),
  ]);
  if (error) throw error;
}

function configureRendererPermissions() {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(permission === "media" && voiceConsentEnabled && webContents === mainWindow?.webContents);
  });
  session.defaultSession.setPermissionCheckHandler((webContents, permission) => (
    permission === "media" && voiceConsentEnabled && webContents === mainWindow?.webContents
  ));
}

function isAllowedYouTubeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && ["youtube.com", "www.youtube.com"].includes(url.hostname);
  } catch {
    return false;
  }
}

function openBrowserWorkspace(url, sessionId) {
  closeBrowserWorkspace();
  const workspaceSession = session.fromPartition(createEphemeralPartition(sessionId));
  workspaceSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  workspaceSession.setPermissionCheckHandler(() => false);
  workspaceSession.webRequest.onBeforeRequest((details, callback) => callback({ cancel: shouldBlockBrowserRequest(details, url) }));
  workspaceSession.on("will-download", (_event, item) => item.cancel());
  const view = new BrowserView({
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      partition: createEphemeralPartition(sessionId),
      preload: path.join(__dirname, "browserWorkspacePreload.js"),
    },
  });
  view.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  view.webContents.on("will-attach-webview", (event) => event.preventDefault());
  view.webContents.on("will-navigate", (event, target) => {
    if (!isApprovedWorkspaceTarget(target, url)) event.preventDefault();
  });
  view.webContents.on("before-input-event", (_event, input) => {
    if (input.type === "keyDown" && input.key === "Escape") closeBrowserWorkspace();
  });
  browserWorkspace = { view, session: workspaceSession, sessionId };
  mainWindow.addBrowserView(view);
  resizeBrowserWorkspace();
  return view.webContents.loadURL(url);
}

function registerIpcHandlers(port) {
  ipcMain.handle(IPC_CHANNELS.APP_INFO, (event) => {
    const senderIsDashboard =
      event.sender === mainWindow?.webContents && isAllowedNavigation(event.sender.getURL(), port);
    if (!senderIsDashboard) throw new Error("IPC request denied");

    return createAppInfo({ version: app.getVersion(), platform: process.platform });
  });
  ipcMain.handle(IPC_CHANNELS.VOICE_CONSENT, (event, enabled) => {
    if (event.sender !== mainWindow?.webContents || typeof enabled !== "boolean") throw new Error("Voice consent denied");
    voiceConsentEnabled = enabled;
    return { enabled: voiceConsentEnabled };
  });
  ipcMain.handle(IPC_CHANNELS.OPEN_YOUTUBE, async (event, url) => {
    if (event.sender !== mainWindow?.webContents || !isAllowedYouTubeUrl(url)) throw new Error("External navigation denied");
    await shell.openExternal(url);
    return { opened: true };
  });
  ipcMain.handle(IPC_CHANNELS.OPEN_BROWSER_WORKSPACE, async (event, url, permissionRequestId) => {
    if (event.sender !== mainWindow?.webContents || typeof permissionRequestId !== "string" || !isAllowedWorkspaceUrl(url)) throw new Error("Browser workspace denied");
    const target = canonicalizeWorkspaceTarget(url);
    const sessionId = createBrowserSessionId();
    const { token } = issueBrowserApprovalToken({ requestId: permissionRequestId, action: BROWSER_ACTION, target, sessionId });
    consumeBrowserApprovalToken({ token, action: BROWSER_ACTION, target, sessionId });
    await openBrowserWorkspace(target, sessionId);
    return { opened: true };
  });
}

app.whenReady().then(async () => {
  configureRendererPermissions();
  const port = getPort();
  await startBackend(port);
  registerIpcHandlers(port);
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
  ipcMain.removeHandler(IPC_CHANNELS.APP_INFO);
  ipcMain.removeHandler(IPC_CHANNELS.VOICE_CONSENT);
  ipcMain.removeHandler(IPC_CHANNELS.OPEN_YOUTUBE);
  ipcMain.removeHandler(IPC_CHANNELS.OPEN_BROWSER_WORKSPACE);
  closeBrowserWorkspace();
  if (backendServer?.listening) backendServer.close();
});
