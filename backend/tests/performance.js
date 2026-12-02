const assert = require("node:assert/strict");
const { evaluateModelRun, getMode, parseModelSizeB } = require("../services/performanceModes");

function run() {
  assert.equal(getMode().id, "eco");
  assert.equal(getMode("cloud-assisted").cloudEnabled, false);
  assert.equal(parseModelSizeB("qwen2.5:3b"), 3);
  assert.equal(parseModelSizeB("phi3:mini"), null);

  assert.equal(evaluateModelRun({ mode: "eco", model: "qwen2.5:1b", ramPercent: 40 }).allowed, true);
  assert.equal(evaluateModelRun({ mode: "eco", model: "qwen2.5:3b", ramPercent: 40 }).code, "model_too_large");
  assert.equal(evaluateModelRun({ mode: "standard", model: "qwen2.5:3b", ramPercent: 80 }).code, "memory_pressure");
  assert.equal(evaluateModelRun({ mode: "standard", model: "phi3:mini", ramPercent: 40 }).code, "model_size_unknown");
  assert.equal(evaluateModelRun({ mode: "standard", model: "qwen2.5:1b", activeTasks: 1 }).code, "task_already_active");
}

try {
  run();
  console.log("Performance mode checks passed.");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
