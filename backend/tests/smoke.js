const assert = require("node:assert/strict");
const { once } = require("node:events");
const { startServer } = require("../server");

async function run() {
  const server = startServer({ port: 0, ambientLogs: false });
  await once(server, "listening");

  try {
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    const healthResponse = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthResponse.status, 200);
    const health = await healthResponse.json();
    assert.equal(health.ok, true);
    assert.equal(health.service, "jarvis-backend");

    const statusResponse = await fetch(`${baseUrl}/api/status`);
    assert.equal(statusResponse.status, 200);
    const status = await statusResponse.json();
    assert.equal(typeof status.ram, "number");
    assert.ok(["connected", "unavailable"].includes(status.network));
    assert.ok(status.updatedAt);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

run()
  .then(() => console.log("Smoke test passed."))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
