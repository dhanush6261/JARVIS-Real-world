const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434";
const OLLAMA_TIMEOUT_MS = 1500;

function resolveOllamaUrl(value = process.env.JARVIS_OLLAMA_URL || DEFAULT_OLLAMA_URL) {
  const url = new URL(value);
  const isLoopback = url.hostname === "127.0.0.1" || url.hostname === "::1";
  if (url.protocol !== "http:" || !isLoopback || url.username || url.password) {
    throw new Error("JARVIS_OLLAMA_URL must use a loopback http URL");
  }
  return url.origin;
}

async function getOllamaStatus({ fetchImpl = fetch, ollamaUrl } = {}) {
  let baseUrl;
  try {
    baseUrl = resolveOllamaUrl(ollamaUrl);
  } catch {
    return {
      provider: "ollama",
      status: "configuration_error",
      message: "Ollama URL must be a loopback HTTP address.",
      models: [],
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), OLLAMA_TIMEOUT_MS);
  try {
    const response = await fetchImpl(`${baseUrl}/api/tags`, { signal: controller.signal });
    if (!response.ok) throw new Error("Ollama returned an error");
    const body = await response.json();
    return {
      provider: "ollama",
      status: "available",
      message: "Local Ollama is available. Models remain unloaded until a chat task requests one.",
      models: Array.isArray(body.models)
        ? body.models.map((model) => ({ name: String(model.name), size: Number(model.size) || null }))
        : [],
    };
  } catch {
    return {
      provider: "ollama",
      status: "unavailable",
      message: "Ollama is not running locally. Install and start it only when you are ready to use local AI.",
      models: [],
    };
  } finally {
    clearTimeout(timeout);
  }
}

function getProviderStatus(options) {
  return Promise.all([getOllamaStatus(options)]).then(([ollama]) => ({
    local: ollama,
    cloud: {
      enabled: false,
      status: "disabled",
      message: "Cloud AI is disabled by default and is not configured in this MVP stage.",
    },
  }));
}

module.exports = { DEFAULT_OLLAMA_URL, getOllamaStatus, getProviderStatus, resolveOllamaUrl };
