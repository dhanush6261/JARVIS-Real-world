const crypto = require("node:crypto");
const express = require("express");
const db = require("../db/database");
const { addAuditLog, addLog } = require("../services/logger");
const { evaluateTaskRun } = require("../services/taskPolicy");

const MAX_STEPS = 20;
const MAX_DELAY_MS = 5000;
const PLAN_RETENTION = 50;

function toPlan(database, id) {
  const plan = database.prepare("SELECT * FROM task_plans WHERE id = ?").get(id);
  if (!plan) return null;
  const steps = database.prepare("SELECT * FROM task_steps WHERE plan_id = ? ORDER BY step_index ASC").all(id)
    .map((step) => ({ ...step, payload: JSON.parse(step.payload) }));
  return { ...plan, steps };
}

function normalizeSteps(steps) {
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > MAX_STEPS) return { error: `steps must contain 1-${MAX_STEPS} items` };
  const normalized = [];
  for (const [index, step] of steps.entries()) {
    if (!step || typeof step !== "object") return { error: `step ${index + 1} is invalid` };
    if (step.type === "log") {
      if (typeof step.label !== "string" || !step.label.trim() || step.label.trim().length > 120) return { error: `log step ${index + 1} needs a label up to 120 characters` };
      normalized.push({ type: "log", payload: { label: step.label.trim() } });
    } else if (step.type === "delay") {
      if (!Number.isInteger(step.durationMs) || step.durationMs < 0 || step.durationMs > MAX_DELAY_MS) return { error: `delay step ${index + 1} must be 0-${MAX_DELAY_MS} ms` };
      normalized.push({ type: "delay", payload: { durationMs: step.durationMs } });
    } else return { error: `step ${index + 1} type must be log or delay` };
  }
  return { steps: normalized };
}

class TaskPlanner {
  constructor({ database = db, audit = addAuditLog, log = addLog, admission = evaluateTaskRun } = {}) {
    this.database = database;
    this.audit = audit;
    this.log = log;
    this.admission = admission;
    this.running = new Map();
  }

  create(title, steps) {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.database.exec("BEGIN");
    try {
      this.database.prepare("INSERT INTO task_plans (id, title, status, created_at) VALUES (?, ?, 'draft', ?)").run(id, title, now);
      const insert = this.database.prepare("INSERT INTO task_steps (plan_id, step_index, type, payload, status) VALUES (?, ?, ?, ?, 'pending')");
      steps.forEach((step, index) => insert.run(id, index, step.type, JSON.stringify(step.payload)));
      this.database.prepare("DELETE FROM task_plans WHERE id NOT IN (SELECT id FROM task_plans ORDER BY created_at DESC LIMIT ?)").run(PLAN_RETENTION);
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
    this.audit("task.created", { planId: id, stepCount: steps.length });
    return toPlan(this.database, id);
  }

  start(id) {
    const plan = toPlan(this.database, id);
    if (!plan) return { error: "plan not found", status: 404 };
    if (plan.status !== "draft") return { error: "only draft plans can run", status: 409 };
    const admission = this.admission({ database: this.database, activeTasks: this.running.size });
    if (!admission.allowed) return { error: admission.message, code: admission.code, status: 409 };
    this.database.prepare("UPDATE task_plans SET status = 'running', started_at = ? WHERE id = ?").run(new Date().toISOString(), id);
    this.audit("task.started", { planId: id, stepCount: plan.steps.length });
    const controller = { cancelled: false, timer: null, resolveDelay: null };
    this.running.set(id, controller);
    void this.execute(id, controller);
    return { plan: toPlan(this.database, id) };
  }

  cancel(id) {
    const plan = toPlan(this.database, id);
    if (!plan) return { error: "plan not found", status: 404 };
    if (plan.status !== "running") return { error: "only running plans can be cancelled", status: 409 };
    const controller = this.running.get(id);
    if (controller) {
      controller.cancelled = true;
      if (controller.timer) clearTimeout(controller.timer);
      if (controller.resolveDelay) controller.resolveDelay();
    }
    const now = new Date().toISOString();
    this.database.prepare("UPDATE task_plans SET status = 'cancelled', completed_at = ? WHERE id = ?").run(now, id);
    this.database.prepare("UPDATE task_steps SET status = 'cancelled', completed_at = ? WHERE plan_id = ? AND status IN ('pending', 'running')").run(now, id);
    this.audit("task.cancelled", { planId: id });
    return { plan: toPlan(this.database, id) };
  }

  async execute(id, controller) {
    try {
      const steps = this.database.prepare("SELECT * FROM task_steps WHERE plan_id = ? ORDER BY step_index ASC").all(id);
      for (const step of steps) {
        if (controller.cancelled) return;
        this.database.prepare("UPDATE task_steps SET status = 'running', started_at = ? WHERE id = ?").run(new Date().toISOString(), step.id);
        const payload = JSON.parse(step.payload);
        if (step.type === "delay") {
          await new Promise((resolve) => {
            controller.resolveDelay = resolve;
            controller.timer = setTimeout(resolve, payload.durationMs);
          });
          controller.timer = null;
          controller.resolveDelay = null;
        }
        if (controller.cancelled) return;
        this.database.prepare("UPDATE task_steps SET status = 'completed', completed_at = ? WHERE id = ?").run(new Date().toISOString(), step.id);
        this.log(`Task plan step ${step.step_index + 1} completed`, "task");
      }
      this.database.prepare("UPDATE task_plans SET status = 'completed', completed_at = ? WHERE id = ? AND status = 'running'").run(new Date().toISOString(), id);
      this.audit("task.completed", { planId: id, stepCount: steps.length });
    } catch (_error) {
      this.database.prepare("UPDATE task_plans SET status = 'failed', completed_at = ?, failure_reason = ? WHERE id = ?").run(new Date().toISOString(), "execution failed", id);
      this.audit("task.failed", { planId: id, reason: "execution failed" });
    } finally {
      this.running.delete(id);
    }
  }
}

function createTasksRouter({ planner = new TaskPlanner() } = {}) {
  const router = express.Router();
  router.get("/", (_req, res) => res.json(planner.database.prepare("SELECT id FROM task_plans ORDER BY created_at DESC LIMIT ?").all(PLAN_RETENTION).map(({ id }) => toPlan(planner.database, id))));
  router.get("/:id", (req, res) => {
    const plan = toPlan(planner.database, req.params.id);
    return plan ? res.json(plan) : res.status(404).json({ error: "plan not found" });
  });
  router.post("/", (req, res) => {
    const { title, steps } = req.body || {};
    if (typeof title !== "string" || !title.trim() || title.trim().length > 120) return res.status(400).json({ error: "title must be 1-120 characters" });
    const normalized = normalizeSteps(steps);
    return normalized.error ? res.status(400).json({ error: normalized.error }) : res.status(201).json(planner.create(title.trim(), normalized.steps));
  });
  router.post("/:id/run", (req, res) => {
    const result = planner.start(req.params.id);
    return result.error ? res.status(result.status).json({ error: result.error, ...(result.code ? { code: result.code } : {}) }) : res.status(202).json(result.plan);
  });
  router.post("/:id/cancel", (req, res) => {
    const result = planner.cancel(req.params.id);
    return result.error ? res.status(result.status).json({ error: result.error }) : res.json(result.plan);
  });
  return router;
}

module.exports = { TaskPlanner, createTasksRouter, normalizeSteps, MAX_DELAY_MS, MAX_STEPS };
