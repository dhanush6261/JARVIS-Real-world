const assert = require("node:assert/strict");
const { once } = require("node:events");
const { startServer } = require("../server");

async function run() {
  const server = startServer({ port: 0, ambientLogs: false });
  await once(server, "listening");
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/memory`;
    const initial = await (await fetch(base)).json();
    assert.equal(initial.enabled, false);
    const blocked = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: "never save this while off" }) });
    assert.equal(blocked.status, 403);
    assert.equal((await fetch(`${base}/settings`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: true }) })).status, 200);
    const created = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: "Remember this local preference", scope: "persistent" }) });
    assert.equal(created.status, 201);
    const entry = await created.json();
    const exported = await (await fetch(`${base}/export`)).json();
    assert.equal(exported.entries.some((item) => item.id === entry.id), true);
    const auditEntries = await (await fetch(`http://127.0.0.1:${server.address().port}/api/audit?limit=20`)).json();
    assert.equal(JSON.stringify(auditEntries).includes("Remember this local preference"), false);
    assert.equal((await fetch(`${base}/${entry.id}`, { method: "DELETE" })).status, 204);
    assert.equal((await fetch(base, { method: "DELETE" })).status, 204);
    await fetch(`${base}/settings`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: false }) });
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

run().then(() => console.log("Memory privacy checks passed.")).catch((error) => { console.error(error); process.exitCode = 1; });
