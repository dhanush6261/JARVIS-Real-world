const assert = require("node:assert/strict");
const {
  getOllamaStatus,
  getProviderStatus,
  findInstalledModel,
  resolveOllamaUrl,
} = require("../services/providers");

async function run() {
  assert.equal(resolveOllamaUrl("http://127.0.0.1:11434/path"), "http://127.0.0.1:11434");
  assert.throws(() => resolveOllamaUrl("https://example.com"));

  const available = await getOllamaStatus({
    ollamaUrl: "http://127.0.0.1:11434",
    fetchImpl: async () => ({ ok: true, json: async () => ({ models: [{ name: "tiny:latest", size: 123 }] }) }),
  });
  assert.deepEqual(available, {
    provider: "ollama",
    status: "available",
    message: "Local Ollama is available. Models remain unloaded until a chat task requests one.",
    models: [{ name: "tiny:latest", size: 123 }],
  });

  const unavailable = await getOllamaStatus({
    ollamaUrl: "http://127.0.0.1:11434",
    fetchImpl: async () => { throw new Error("offline"); },
  });
  assert.equal(unavailable.status, "unavailable");
  assert.equal(unavailable.models.length, 0);

  let remoteFetchCalled = false;
  const remoteUrl = await getOllamaStatus({
    ollamaUrl: "http://192.168.1.10:11434",
    fetchImpl: async () => {
      remoteFetchCalled = true;
      throw new Error("must not be called");
    },
  });
  assert.equal(remoteUrl.status, "configuration_error");
  assert.equal(remoteFetchCalled, false);

  assert.deepEqual(
    findInstalledModel([{ name: "qwen2.5:3b", size: 2_000_000_000 }], "qwen2.5:3b"),
    { name: "qwen2.5:3b", size: 2_000_000_000 }
  );
  assert.equal(findInstalledModel([{ name: "qwen2.5:3b", size: 0 }], "qwen2.5:3b"), null);

  const providers = await getProviderStatus({
    ollamaUrl: "http://127.0.0.1:11434",
    fetchImpl: async () => { throw new Error("offline"); },
  });
  assert.equal(providers.cloud.enabled, false);
  assert.equal(providers.cloud.status, "disabled");
}

run()
  .then(() => console.log("Provider gateway checks passed."))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
