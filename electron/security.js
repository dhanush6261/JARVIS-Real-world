const LOCAL_DASHBOARD_ORIGIN = "http://127.0.0.1";

function isAllowedNavigation(url, port) {
  try {
    const target = new URL(url);
    return (
      target.protocol === "http:" &&
      target.hostname === "127.0.0.1" &&
      target.port === String(port)
    );
  } catch {
    return false;
  }
}

module.exports = { LOCAL_DASHBOARD_ORIGIN, isAllowedNavigation };
