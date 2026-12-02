const assert = require("node:assert/strict");
const { once } = require("node:events");
const { startServer } = require("../server");
const { redact } = require("../services/logger");

async function run() {
  assert.deepEqual(redact({ apiKey: "secret-value", note: "Bearer abc123" }), {
    apiKey: "[REDACTED]",
    note: "Bearer [REDACTED]",
  });
  const server = startServer({ port: 0, ambientLogs: false });
  await once(server, "listening");

  try {
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;
    assert.equal(server.address().address, "127.0.0.1");

    const healthResponse = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthResponse.status, 200);
    const health = await healthResponse.json();
    assert.equal(health.ok, true);
    assert.equal(health.service, "jarvis-backend");

    const statusResponse = await fetch(`${baseUrl}/api/status`);
    assert.equal(statusResponse.status, 200);
    const status = await statusResponse.json();
    assert.equal(typeof status.ram, "number");
    assert.ok(status.ramTotalBytes > 0);
    assert.ok(status.ramFreeBytes >= 0);
    assert.ok(["connected", "unavailable"].includes(status.network));
    assert.ok(status.updatedAt);

    const logsResponse = await fetch(`${baseUrl}/api/logs?limit=-1`);
    assert.equal(logsResponse.status, 200);
    assert.ok((await logsResponse.json()).length <= 200);

    const invalidSettingsResponse = await fetch(`${baseUrl}/api/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ latitude: 200 }),
    });
    assert.equal(invalidSettingsResponse.status, 400);

    const oversizedLogResponse = await fetch(`${baseUrl}/api/logs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "x".repeat(33 * 1024) }),
    });
    assert.equal(oversizedLogResponse.status, 413);

    assert.equal(healthResponse.headers.get("x-frame-options"), "DENY");

    const auditResponse = await fetch(`${baseUrl}/api/audit?limit=5`);
    assert.equal(auditResponse.status, 200);
    assert.ok(Array.isArray(await auditResponse.json()));

    const providersResponse = await fetch(`${baseUrl}/api/providers/status`);
    assert.equal(providersResponse.status, 200);
    const providers = await providersResponse.json();
    assert.ok(["available", "unavailable", "configuration_error"].includes(providers.local.status));
    assert.equal(providers.cloud.enabled, false);
    assert.equal(providers.cloud.status, "disabled");

    const performanceResponse = await fetch(`${baseUrl}/api/performance`);
    assert.equal(performanceResponse.status, 200);
    const performance = await performanceResponse.json();
    assert.equal(performance.mode, "eco");
    assert.equal(performance.policy.cloudEnabled, false);

    const modeUpdateResponse = await fetch(`${baseUrl}/api/performance`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "standard" }),
    });
    assert.equal(modeUpdateResponse.status, 200);
    assert.equal((await modeUpdateResponse.json()).mode, "standard");

    const modeRestoreResponse = await fetch(`${baseUrl}/api/performance`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "eco" }),
    });
    assert.equal(modeRestoreResponse.status, 200);

    const unverifiedChatResponse = await fetch(`${baseUrl}/api/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestId: "small-chat", model: "qwen2.5:3b", messages: [{ role: "user", content: "Hello" }] }),
    });
    assert.ok([409, 503].includes(unverifiedChatResponse.status));

    const invalidChatResponse = await fetch(`${baseUrl}/api/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestId: "bad id", model: "tiny:latest", messages: [] }),
    });
    assert.equal(invalidChatResponse.status, 400);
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
