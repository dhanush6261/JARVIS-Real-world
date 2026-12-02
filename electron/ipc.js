const IPC_CHANNELS = Object.freeze({
  APP_INFO: "jarvis:app-info",
});

function createAppInfo({ version, platform }) {
  return Object.freeze({
    version: String(version),
    platform: String(platform),
    runtime: "electron",
  });
}

module.exports = { IPC_CHANNELS, createAppInfo };
