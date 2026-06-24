// services/eventBus.js
// -----------------------------------------------------------------------------
// A minimal Server-Sent Events (SSE) hub. Any route can call broadcast(event)
// to push a message to every browser currently subscribed to /api/logs/stream,
// which is what makes the JARVIS LOGS panel update live without polling.
// -----------------------------------------------------------------------------
const clients = new Set();

function subscribe(res) {
  clients.add(res);
  res.on("close", () => clients.delete(res));
}

function broadcast(payload) {
  const line = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    res.write(line);
  }
}

module.exports = { subscribe, broadcast };
