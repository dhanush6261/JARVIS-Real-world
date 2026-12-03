const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { isAllowedNavigation } = require("../electron/security");
const { IPC_CHANNELS, createAppInfo } = require("../electron/ipc");

const mainSource = fs.readFileSync(path.join(__dirname, "..", "electron", "main.js"), "utf8");
const preloadSource = fs.readFileSync(path.join(__dirname, "..", "electron", "preload.js"), "utf8");
const appSource = fs.readFileSync(path.join(__dirname, "..", "frontend", "js", "app.js"), "utf8");

assert.equal(isAllowedNavigation("http://127.0.0.1:3000", 3000), true);
assert.equal(isAllowedNavigation("http://127.0.0.1:4000", 3000), false);
assert.equal(isAllowedNavigation("https://example.com", 3000), false);
assert.equal(isAllowedNavigation("http://localhost:3000", 3000), false);
assert.equal(isAllowedNavigation("file:///C:/Windows/System32", 3000), false);
assert.match(mainSource, /contextIsolation:\s*true/);
assert.match(mainSource, /sandbox:\s*true/);
assert.match(mainSource, /nodeIntegration:\s*false/);
assert.match(mainSource, /configureRendererPermissions/);
assert.match(mainSource, /permission === "media" && voiceConsentEnabled/);
assert.match(mainSource, /setWindowOpenHandler/);
assert.match(mainSource, /await startBackend\(port\)/);
assert.match(mainSource, /ipcMain\.handle\(IPC_CHANNELS\.APP_INFO/);
assert.match(mainSource, /event\.sender === mainWindow\?\.webContents/);
assert.ok(
  mainSource.indexOf("registerIpcHandlers(port);") < mainSource.lastIndexOf("createWindow(port);"),
  "IPC handlers must be ready before the dashboard renderer loads"
);
assert.match(preloadSource, /contextBridge\.exposeInMainWorld\("jarvisDesktop", desktopApi\)/);
assert.match(preloadSource, /ipcRenderer\.invoke\(APP_INFO_CHANNEL\)/);
assert.match(preloadSource, /ipcRenderer\.invoke\(VOICE_CONSENT_CHANNEL/);
assert.match(preloadSource, /ipcRenderer\.invoke\(OPEN_YOUTUBE_CHANNEL/);
assert.match(preloadSource, /ipcRenderer\.invoke\(OPEN_BROWSER_WORKSPACE_CHANNEL/);
assert.doesNotMatch(preloadSource, /ipcRenderer\.(send|on|removeListener)/);
assert.deepEqual(createAppInfo({ version: "0.1.0", platform: "win32" }), {
  version: "0.1.0",
  platform: "win32",
  runtime: "electron",
});
assert.equal(IPC_CHANNELS.APP_INFO, "jarvis:app-info");
assert.equal(IPC_CHANNELS.VOICE_CONSENT, "jarvis:voice-consent");
assert.equal(IPC_CHANNELS.OPEN_YOUTUBE, "jarvis:open-youtube");
assert.equal(IPC_CHANNELS.OPEN_BROWSER_WORKSPACE, "jarvis:open-browser-workspace");
assert.match(appSource, /let voiceEnabled = false/);
assert.doesNotMatch(appSource, /window\.open\(/);
assert.match(mainSource, /BrowserView/);
assert.match(mainSource, /request\.status !== "approved"/);
assert.match(mainSource, /request\.capability !== "browser"/);
assert.doesNotMatch(mainSource, /mail\.google\.com|keep\.google\.com/);
assert.match(appSource, /BROWSER_WORKSPACE_HOSTS/);
assert.doesNotMatch(appSource, /window\.addEventListener\("load", \(\) => \{\s*recognition\.start\(\)/);

console.log("Electron shell security checks passed.");
