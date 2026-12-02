const PERFORMANCE_MODES = Object.freeze({
  eco: Object.freeze({
    id: "eco",
    label: "Eco",
    maxModelDiskBytes: 2.5 * 1024 ** 3,
    minTotalRamBytes: 8 * 1024 ** 3,
    reserveRamBytes: 2.5 * 1024 ** 3,
    maxConcurrentTasks: 1,
    browserPolicy: "unload-local-model",
    cloudEnabled: false,
  }),
  standard: Object.freeze({
    id: "standard",
    label: "Standard",
    maxModelDiskBytes: 4.5 * 1024 ** 3,
    // A marketed 12 GB laptop is commonly reported by Windows as a little
    // under 12 GiB, so this admits the intended 12 GB class without admitting
    // 8 GB devices.
    minTotalRamBytes: 11 * 1024 ** 3,
    reserveRamBytes: 3 * 1024 ** 3,
    maxConcurrentTasks: 1,
    browserPolicy: "pause-local-model-under-pressure",
    cloudEnabled: false,
  }),
  "cloud-assisted": Object.freeze({
    id: "cloud-assisted",
    label: "Cloud-Assisted",
    maxModelDiskBytes: 4.5 * 1024 ** 3,
    minTotalRamBytes: 11 * 1024 ** 3,
    reserveRamBytes: 3 * 1024 ** 3,
    maxConcurrentTasks: 1,
    browserPolicy: "pause-local-model-under-pressure",
    cloudEnabled: false,
  }),
});

const DEFAULT_MODE = "eco";

function getMode(id = DEFAULT_MODE) {
  return PERFORMANCE_MODES[id] || PERFORMANCE_MODES[DEFAULT_MODE];
}

function evaluateModelRun({ mode, modelSizeBytes, totalRamBytes, freeRamBytes, activeTasks = 0 } = {}) {
  const policy = getMode(mode);
  if (activeTasks >= policy.maxConcurrentTasks) {
    return { allowed: false, code: "task_already_active", message: "Performance mode runs one task at a time." };
  }
  if (!Number.isFinite(modelSizeBytes) || modelSizeBytes <= 0) {
    return { allowed: false, code: "model_size_unknown", message: "JARVIS could not verify the installed model size." };
  }
  if (!Number.isFinite(totalRamBytes) || totalRamBytes < policy.minTotalRamBytes) {
    return { allowed: false, code: "insufficient_total_memory", message: `${policy.label} mode needs at least ${Math.round(policy.minTotalRamBytes / 1024 ** 3)} GB total RAM.` };
  }
  if (modelSizeBytes > policy.maxModelDiskBytes) {
    return { allowed: false, code: "model_too_large", message: `${policy.label} mode does not permit this installed model size.` };
  }
  const requiredFreeBytes = Math.ceil(policy.reserveRamBytes + modelSizeBytes * 1.35);
  if (!Number.isFinite(freeRamBytes) || freeRamBytes < requiredFreeBytes) {
    return { allowed: false, code: "memory_pressure", message: `${policy.label} mode needs more free RAM before loading this model.` };
  }
  return { allowed: true, requiredFreeBytes, policy };
}

module.exports = { DEFAULT_MODE, PERFORMANCE_MODES, evaluateModelRun, getMode };
