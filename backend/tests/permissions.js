const assert = require("node:assert/strict");
const { once } = require("node:events");
const { startServer } = require("../server");

async function run() {
  const server = startServer({ port: 0, ambientLogs: false });
  await once(server, "listening");
  try {
    const root = `http://127.0.0.1:${server.address().port}`;
    const base = `${root}/api/permissions`;
    const invalid = await fetch(`${base}/requests`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ capability: "shell", operation: "run command" }) });
    assert.equal(invalid.status, 400);
    const created = await fetch(`${base}/requests`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ capability: "files", operation: "Organize Downloads" }) });
    assert.equal(created.status, 201);
    const request = await created.json();
    assert.equal(request.status, "pending");
    const approved = await (await fetch(`${base}/requests/${request.id}/approve`, { method: "POST" })).json();
    assert.equal(approved.status, "approved");
    const revoked = await (await fetch(`${base}/requests/${request.id}/revoke`, { method: "POST" })).json();
    assert.equal(revoked.status, "revoked");
    assert.equal((await fetch(`${base}/requests/${request.id}/approve`, { method: "POST" })).status, 409);
    const audits = await (await fetch(`${root}/api/audit?limit=20`)).json();
    const serialized = JSON.stringify(audits);
    assert.equal(serialized.includes("Organize Downloads"), false);
    assert.equal(audits.some((entry) => entry.action === "permission.approved"), true);
    assert.equal(audits.some((entry) => entry.action === "permission.revoked"), true);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

run().then(() => console.log("Permission policy checks passed.")).catch((error) => { console.error(error); process.exitCode = 1; });
