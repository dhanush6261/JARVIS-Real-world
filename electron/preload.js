const { contextBridge, ipcRenderer } = require("electron");

// This literal is intentionally kept here: sandboxed preloads can import the
// Electron bridge but cannot rely on arbitrary local Node module imports.
const APP_INFO_CHANNEL = "jarvis:app-info";

const desktopApi = Object.freeze({
  getAppInfo: () => ipcRenderer.invoke(APP_INFO_CHANNEL),
});

contextBridge.exposeInMainWorld("jarvisDesktop", desktopApi);
