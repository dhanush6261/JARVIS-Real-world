const PERFORMANCE_MODES = Object.freeze({
  eco: Object.freeze({
    id: "eco",
    label: "Eco",
    maxModelSizeB: 1,
    maxRamPercent: 65,
    maxConcurrentTasks: 1,
    browserPolicy: "unload-local-model",
    cloudEnabled: false,
  }),
  standard: Object.freeze({
    id: "standard",
    label: "Standard",
    maxModelSizeB: 3,
    maxRamPercent: 75,
    maxConcurrentTasks: 1,
    browserPolicy: "pause-local-model-under-pressure",
    cloudEnabled: false,
  }),
  "cloud-assisted": Object.freeze({
    id: "cloud-assisted",
    label: "Cloud-Assisted",
    maxModelSizeB: 3,
    maxRamPercent: 75,
    maxConcurrentTasks: 1,
    browserPolicy: "pause-local-model-under-pressure",
    cloudEnabled: false,
  }),
});

const DEFAULT_MODE = "eco";

function getMode(id = DEFAULT_MODE) {
  return PERFORMANCE_MODES[id] || PERFORMANCE_MODES[DEFAULT_MODE];
}

function parseModelSizeB(model) {
  const match = typeof model === "string" && model.match(/(?:^|[-_:])(\d+(?:\.\d+)?)b(?:[-_:]|$)/i);
  return match ? Number(match[1]) : null;
}

function evaluateModelRun({ mode, model, ramPercent, activeTasks = 0 } = {}) {
  const policy = getMode(mode);
  const modelSizeB = parseModelSizeB(model);
  if (activeTasks >= policy.maxConcurrentTasks) {
    return { allowed: false, code: "task_already_active", message: "Performance mode runs one task at a time." };
  }
  if (!Number.isFinite(modelSizeB)) {
    return { allowed: false, code: "model_size_unknown", message: "Use a local model name that includes its size, such as :1b or :3b." };
  }
  if (modelSizeB > policy.maxModelSizeB) {
    return { allowed: false, code: "model_too_large", message: `${policy.label} mode allows local models up to ${policy.maxModelSizeB}B.` };
  }
  if (Number.isFinite(ramPercent) && ramPercent >= policy.maxRamPercent) {
    return { allowed: false, code: "memory_pressure", message: `${policy.label} mode is protecting system memory. Close apps or choose a lighter mode/model.` };
  }
  return { allowed: true, modelSizeB, policy };
}

module.exports = { DEFAULT_MODE, PERFORMANCE_MODES, evaluateModelRun, getMode, parseModelSizeB };
