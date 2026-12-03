const { contextBridge, ipcRenderer } = require("electron");

// This literal is intentionally kept here: sandboxed preloads can import the
// Electron bridge but cannot rely on arbitrary local Node module imports.
const APP_INFO_CHANNEL = "jarvis:app-info";
const OPEN_YOUTUBE_CHANNEL = "jarvis:open-youtube";
const VOICE_CONSENT_CHANNEL = "jarvis:voice-consent";

const desktopApi = Object.freeze({
  getAppInfo: () => ipcRenderer.invoke(APP_INFO_CHANNEL),
  openYouTube: (url) => ipcRenderer.invoke(OPEN_YOUTUBE_CHANNEL, url),
  setVoiceConsent: (enabled) => ipcRenderer.invoke(VOICE_CONSENT_CHANNEL, enabled),
});

contextBridge.exposeInMainWorld("jarvisDesktop", desktopApi);
