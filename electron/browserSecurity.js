const crypto = require("node:crypto");

const WORKSPACE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "google.com",
  "www.google.com",
  "maps.google.com",
]);

function canonicalizeWorkspaceTarget(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || !WORKSPACE_HOSTS.has(url.hostname)) {
    throw new Error("Browser workspace target denied");
  }
  url.username = "";
  url.password = "";
  url.hash = "";
  return url.toString();
}

function isAllowedWorkspaceUrl(value) {
  try {
    canonicalizeWorkspaceTarget(value);
    return true;
  } catch {
    return false;
  }
}

function createBrowserSessionId() {
  return crypto.randomUUID();
}

function createEphemeralPartition(sessionId) {
  if (typeof sessionId !== "string" || !/^[a-f0-9-]{36}$/i.test(sessionId)) {
    throw new Error("Invalid browser session");
  }
  return `temp:jarvis-browser-${sessionId}`;
}

function shouldBlockBrowserRequest(details) {
  if (!details || typeof details !== "object") return true;
  if (details.resourceType === "mainFrame") return !isAllowedWorkspaceUrl(details.url);
  if (details.resourceType === "webSocket") return true;
  return details.method !== "GET" && details.method !== "HEAD";
}

module.exports = {
  WORKSPACE_HOSTS,
  canonicalizeWorkspaceTarget,
  isAllowedWorkspaceUrl,
  createBrowserSessionId,
  createEphemeralPartition,
  shouldBlockBrowserRequest,
};
