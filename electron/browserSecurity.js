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

function isApprovedWorkspaceTarget(value, approvedTarget) {
  try {
    return canonicalizeWorkspaceTarget(value) === approvedTarget;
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

function shouldBlockBrowserRequest(details, approvedTarget) {
  if (!details || typeof details !== "object") return true;
  // Check the method before the top-level URL.  A form can target an
  // allowlisted host, but it must not turn that host into an exception for a
  // state-changing main-frame POST/PUT/etc. request.
  if (details.method !== "GET" && details.method !== "HEAD") return true;
  // The one-time approval is for one canonical top-level target, not every
  // page on an otherwise allowed host. This blocks GET-form and link-based
  // transitions to an unapproved sensitive endpoint.
  if (details.resourceType === "mainFrame") return !isApprovedWorkspaceTarget(details.url, approvedTarget);
  if (details.resourceType === "webSocket") return true;
  return false;
}

module.exports = {
  WORKSPACE_HOSTS,
  canonicalizeWorkspaceTarget,
  isAllowedWorkspaceUrl,
  isApprovedWorkspaceTarget,
  createBrowserSessionId,
  createEphemeralPartition,
  shouldBlockBrowserRequest,
};
