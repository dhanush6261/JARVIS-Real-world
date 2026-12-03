const db = require("../db/database");
const { getMode } = require("./performanceModes");

const SETTING_KEY = "performance_mode";

function readTaskMode(database = db) {
  const mode = database.prepare("SELECT value FROM settings WHERE key = ?").get(SETTING_KEY)?.value;
  return getMode(mode);
}

function evaluateTaskRun({ database = db, activeTasks = 0 } = {}) {
  const policy = readTaskMode(database);
  if (activeTasks >= policy.maxConcurrentTasks) {
    return {
      allowed: false,
      code: "task_budget_exceeded",
      message: `${policy.label} mode allows one active task at a time.`,
      policy,
    };
  }
  return { allowed: true, policy };
}

module.exports = { evaluateTaskRun, readTaskMode };
