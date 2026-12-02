const assert = require("node:assert/strict");
const { ChatGatewayError, streamOllamaChat, validateChatRequest } = require("../services/providers");

async function run() {
  assert.throws(() => validateChatRequest({ model: "", messages: [] }), ChatGatewayError);
  assert.throws(() => validateChatRequest({ model: "tiny:latest", messages: [{ role: "tool", content: "no" }] }), ChatGatewayError);

  const chunks = [];
  let submittedBody;
  await streamOllamaChat({
    model: "tiny:latest",
    messages: [{ role: "user", content: "Hello" }],
    onToken: (token) => chunks.push(token),
    fetchImpl: async (_url, options) => {
      submittedBody = JSON.parse(options.body);
      return new Response('{"message":{"content":"Hel"}}\n{"message":{"content":"lo"}}\n', { status: 200 });
    },
  });
  assert.deepEqual(chunks, ["Hel", "lo"]);
  assert.equal(submittedBody.stream, true);
  assert.equal(submittedBody.model, "tiny:latest");

  await assert.rejects(
    () => streamOllamaChat({
      model: "tiny:latest",
      messages: [{ role: "user", content: "Hello" }],
      ollamaUrl: "http://192.168.1.10:11434",
      onToken: () => {},
    }),
    (error) => error.code === "configuration_error"
  );
}

run()
  .then(() => console.log("Streaming chat checks passed."))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
