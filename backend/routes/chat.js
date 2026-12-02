const express = require("express");
const { ChatGatewayError, findInstalledModel, getOllamaStatus, streamOllamaChat, validateChatRequest } = require("../services/providers");
const { evaluateModelRun } = require("../services/performanceModes");
const { readMode } = require("./performance");
const { getFullStatus } = require("../services/systemStats");

const REQUEST_ID = /^[a-zA-Z0-9_-]{1,64}$/;

function writeEvent(res, event, payload) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

function createChatRouter({ chatStreamer = streamOllamaChat, modeLoader = readMode, modelLoader = getOllamaStatus, statusLoader = getFullStatus, sessions = new Map() } = {}) {
  const router = express.Router();

  router.post("/stream", async (req, res) => {
    const requestId = req.body?.requestId;
    if (typeof requestId !== "string" || !REQUEST_ID.test(requestId) || sessions.has(requestId)) {
      return res.status(400).json({ error: "invalid or duplicate requestId" });
    }
    try {
      validateChatRequest({ model: req.body.model, messages: req.body.messages });
    } catch (error) {
      return res.status(400).json({ error: error.message, code: error.code || "invalid_request" });
    }
    let decision;
    try {
      const [status, ollama] = await Promise.all([statusLoader(), modelLoader()]);
      if (ollama.status !== "available") {
        return res.status(503).json({ error: "Ollama is unavailable, so JARVIS cannot verify the local model." });
      }
      const installedModel = findInstalledModel(ollama.models, req.body.model);
      if (!installedModel) {
        return res.status(409).json({ error: "Choose an installed local model with a reported size.", code: "model_not_verified" });
      }
      decision = evaluateModelRun({
        mode: modeLoader(),
        modelSizeBytes: installedModel.size,
        totalRamBytes: status.ramTotalBytes,
        freeRamBytes: status.ramFreeBytes,
        activeTasks: sessions.size,
      });
    } catch {
      return res.status(503).json({ error: "performance policy unavailable" });
    }
    if (!decision.allowed) return res.status(409).json({ error: decision.message, code: decision.code });
    const controller = new AbortController();
    sessions.set(requestId, controller);
    res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    res.flushHeaders();
    res.on("close", () => controller.abort());

    try {
      writeEvent(res, "status", { requestId, state: "streaming" });
      await chatStreamer({
        model: req.body.model,
        messages: req.body.messages,
        signal: controller.signal,
        onToken: (token) => writeEvent(res, "token", { requestId, token }),
      });
      writeEvent(res, "done", { requestId });
    } catch (error) {
      const safe = error instanceof ChatGatewayError ? error : new ChatGatewayError("chat_failed", "Local chat failed.");
      writeEvent(res, "error", { requestId, code: safe.code, message: safe.message });
    } finally {
      sessions.delete(requestId);
      res.end();
    }
  });

  router.post("/:requestId/cancel", (req, res) => {
    const controller = sessions.get(req.params.requestId);
    if (!controller) return res.status(404).json({ error: "active chat not found" });
    controller.abort();
    return res.status(202).json({ requestId: req.params.requestId, cancelled: true });
  });

  return router;
}

module.exports = { createChatRouter };
