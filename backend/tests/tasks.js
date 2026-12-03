const assert = require("node:assert/strict");
const { once } = require("node:events");
const { startServer } = require("../server");
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
  const server = startServer({ port: 0, ambientLogs: false });
  await once(server, "listening");
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/tasks`;
    const invalid = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "bad", steps: [{ type: "shell" }] }) });
    assert.equal(invalid.status, 400);
    const created = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "private task title", steps: [{ type: "log", label: "prepare" }, { type: "delay", durationMs: 20 }, { type: "log", label: "finish" }] }) });
    assert.equal(created.status, 201);
    const plan = await created.json();
    assert.equal((await fetch(`${base}/${plan.id}/run`, { method: "POST" })).status, 202);
    await pause(60);
    const completed = await (await fetch(`${base}/${plan.id}`)).json();
    assert.equal(completed.status, "completed");
    assert.deepEqual(completed.steps.map((step) => step.status), ["completed", "completed", "completed"]);
    const slow = await (await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "cancel me", steps: [{ type: "delay", durationMs: 500 }, { type: "log", label: "must not run" }] }) })).json();
    await fetch(`${base}/${slow.id}/run`, { method: "POST" });
    const competing = await (await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "must wait", steps: [{ type: "log", label: "not concurrent" }] }) })).json();
    const blocked = await fetch(`${base}/${competing.id}/run`, { method: "POST" });
    assert.equal(blocked.status, 409);
    assert.equal((await blocked.json()).code, "task_budget_exceeded");
    await pause(15);
    const cancelled = await (await fetch(`${base}/${slow.id}/cancel`, { method: "POST" })).json();
    assert.equal(cancelled.status, "cancelled");
    assert.deepEqual(cancelled.steps.map((step) => step.status), ["cancelled", "cancelled"]);
    const audits = await (await fetch(`http://127.0.0.1:${server.address().port}/api/audit?limit=50`)).json();
    assert.equal(JSON.stringify(audits).includes("private task title"), false);
    assert.equal(audits.some((entry) => entry.action === "task.completed"), true);
    assert.equal(audits.some((entry) => entry.action === "task.cancelled"), true);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}
run().then(() => console.log("Task planner checks passed.")).catch((error) => { console.error(error); process.exitCode = 1; });
