const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { isAllowedNavigation } = require("../electron/security");

const mainSource = fs.readFileSync(path.join(__dirname, "..", "electron", "main.js"), "utf8");

assert.equal(isAllowedNavigation("http://127.0.0.1:3000", 3000), true);
assert.equal(isAllowedNavigation("http://127.0.0.1:4000", 3000), false);
assert.equal(isAllowedNavigation("https://example.com", 3000), false);
assert.equal(isAllowedNavigation("http://localhost:3000", 3000), false);
assert.equal(isAllowedNavigation("file:///C:/Windows/System32", 3000), false);
assert.match(mainSource, /contextIsolation:\s*true/);
assert.match(mainSource, /sandbox:\s*true/);
assert.match(mainSource, /nodeIntegration:\s*false/);
assert.match(mainSource, /setPermissionRequestHandler/);
assert.match(mainSource, /setWindowOpenHandler/);
assert.match(mainSource, /await startBackend\(port\)/);

console.log("Electron shell security checks passed.");
