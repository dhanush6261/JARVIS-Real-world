const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434";
const OLLAMA_TIMEOUT_MS = 1500;
const MAX_MESSAGE_COUNT = 20;
const MAX_MESSAGE_CHARS = 8000;
const MAX_TOTAL_MESSAGE_CHARS = 16000;

class ChatGatewayError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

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

function findInstalledModel(models, requestedName) {
  if (!Array.isArray(models) || typeof requestedName !== "string") return null;
  return models.find((model) => model.name === requestedName && Number.isFinite(model.size) && model.size > 0) || null;
}

function validateChatRequest({ model, messages }) {
  if (typeof model !== "string" || !/^[a-zA-Z0-9._:-]{1,128}$/.test(model)) {
    throw new ChatGatewayError("invalid_model", "Choose a valid local model name.");
  }
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGE_COUNT) {
    throw new ChatGatewayError("invalid_messages", "Provide between 1 and 20 chat messages.");
  }
  let totalChars = 0;
  const safeMessages = messages.map((message) => {
    if (!message || !["system", "user", "assistant"].includes(message.role) || typeof message.content !== "string") {
      throw new ChatGatewayError("invalid_messages", "Messages must contain a supported role and text content.");
    }
    if (message.content.length > MAX_MESSAGE_CHARS) {
      throw new ChatGatewayError("invalid_messages", "Each message must be 8,000 characters or fewer.");
    }
    totalChars += message.content.length;
    return { role: message.role, content: message.content };
  });
  if (totalChars > MAX_TOTAL_MESSAGE_CHARS) {
    throw new ChatGatewayError("invalid_messages", "The conversation must be 16,000 characters or fewer.");
  }
  return { model, messages: safeMessages };
}

async function streamOllamaChat({ model, messages, signal, onToken, fetchImpl = fetch, ollamaUrl } = {}) {
  const request = validateChatRequest({ model, messages });
  let baseUrl;
  try {
    baseUrl = resolveOllamaUrl(ollamaUrl);
  } catch {
    throw new ChatGatewayError("configuration_error", "Ollama must use a loopback HTTP address.");
  }

  let response;
  try {
    response = await fetchImpl(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...request, stream: true }),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw new ChatGatewayError("cancelled", "Chat request cancelled.");
    throw new ChatGatewayError("ollama_unavailable", "Ollama is unavailable. Start Ollama and try again.");
  }
  if (!response.ok || !response.body) {
    throw new ChatGatewayError("ollama_unavailable", "Ollama could not start this chat request.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  while (true) {
    const { done, value } = await reader.read();
    pending += decoder.decode(value || new Uint8Array(), { stream: !done });
    const lines = pending.split("\n");
    pending = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      let event;
      try { event = JSON.parse(line); } catch { continue; }
      if (typeof event.message?.content === "string" && event.message.content) onToken(event.message.content);
    }
    if (done) break;
  }
  if (pending.trim()) {
    try {
      const event = JSON.parse(pending);
      if (typeof event.message?.content === "string" && event.message.content) onToken(event.message.content);
    } catch { /* Ignore incomplete provider output. */ }
  }
}

module.exports = {
  ChatGatewayError,
  DEFAULT_OLLAMA_URL,
  getOllamaStatus,
  getProviderStatus,
  findInstalledModel,
  resolveOllamaUrl,
  streamOllamaChat,
  validateChatRequest,
};
