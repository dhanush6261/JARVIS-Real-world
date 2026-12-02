const assert = require("node:assert/strict");
const { evaluateModelRun, getMode } = require("../services/performanceModes");

const GIB = 1024 ** 3;

function run() {
  assert.equal(getMode().id, "eco");
  assert.equal(getMode("cloud-assisted").cloudEnabled, false);
  assert.equal(evaluateModelRun({ mode: "eco", modelSizeBytes: 1.5 * GIB, totalRamBytes: 12 * GIB, freeRamBytes: 5 * GIB }).allowed, true);
  assert.equal(evaluateModelRun({ mode: "eco", modelSizeBytes: 3 * GIB, totalRamBytes: 12 * GIB, freeRamBytes: 8 * GIB }).code, "model_too_large");
  assert.equal(evaluateModelRun({ mode: "standard", modelSizeBytes: 3 * GIB, totalRamBytes: 8 * GIB, freeRamBytes: 6 * GIB }).code, "insufficient_total_memory");
  assert.equal(evaluateModelRun({ mode: "standard", modelSizeBytes: 3 * GIB, totalRamBytes: 12 * GIB, freeRamBytes: 5 * GIB }).code, "memory_pressure");
  assert.equal(evaluateModelRun({ mode: "standard", modelSizeBytes: 3 * GIB, totalRamBytes: 16 * GIB, freeRamBytes: 8 * GIB }).allowed, true);
  assert.equal(evaluateModelRun({ mode: "standard", modelSizeBytes: 1.5 * GIB, totalRamBytes: 12 * GIB, freeRamBytes: 8 * GIB, activeTasks: 1 }).code, "task_already_active");
}

try {
  run();
  console.log("Performance mode checks passed.");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
