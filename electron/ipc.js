const IPC_CHANNELS = Object.freeze({
  APP_INFO: "jarvis:app-info",
  OPEN_YOUTUBE: "jarvis:open-youtube",
  OPEN_BROWSER_WORKSPACE: "jarvis:open-browser-workspace",
  VOICE_CONSENT: "jarvis:voice-consent",
});

function createAppInfo({ version, platform }) {
  return Object.freeze({
    version: String(version),
    platform: String(platform),
    runtime: "electron",
  });
}

module.exports = { IPC_CHANNELS, createAppInfo };
