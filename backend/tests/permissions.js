const assert = require("node:assert/strict");
const { once } = require("node:events");
const { startServer } = require("../server");
const {
  BROWSER_ACTION,
  consumeBrowserApprovalToken,
  issueBrowserApprovalToken,
} = require("../routes/permissions");

const TARGET = "https://www.youtube.com/";

async function createBrowserRequest(base, expiresInSeconds = 300) {
  const response = await fetch(`${base}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ capability: "browser", operation: `Browse ${TARGET}`, expiresInSeconds }),
  });
  assert.equal(response.status, 201);
  return response.json();
}

async function run() {
  const server = startServer({ port: 0, ambientLogs: false });
  await once(server, "listening");
  try {
    const root = `http://127.0.0.1:${server.address().port}`;
    const base = `${root}/api/permissions`;
    const invalid = await fetch(`${base}/requests`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ capability: "shell", operation: "run command" }) });
    assert.equal(invalid.status, 400);
    const created = await fetch(`${base}/requests`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ capability: "files", operation: "Organize Downloads" }) });
    assert.equal(created.status, 201);
    const request = await created.json();
    assert.equal(request.status, "pending");
    const approved = await (await fetch(`${base}/requests/${request.id}/approve`, { method: "POST" })).json();
    assert.equal(approved.status, "approved");
    const revoked = await (await fetch(`${base}/requests/${request.id}/revoke`, { method: "POST" })).json();
    assert.equal(revoked.status, "revoked");
    assert.equal((await fetch(`${base}/requests/${request.id}/approve`, { method: "POST" })).status, 409);
    const audits = await (await fetch(`${root}/api/audit?limit=20`)).json();
    const serialized = JSON.stringify(audits);
    assert.equal(serialized.includes("Organize Downloads"), false);
    assert.equal(audits.some((entry) => entry.action === "permission.approved"), true);
    assert.equal(audits.some((entry) => entry.action === "permission.revoked"), true);

    const denied = await createBrowserRequest(base);
    assert.throws(() => issueBrowserApprovalToken({ requestId: denied.id, action: BROWSER_ACTION, target: TARGET, sessionId: "session-denied" }), /not approved/);
    await fetch(`${base}/requests/${denied.id}/deny`, { method: "POST" });
    assert.throws(() => issueBrowserApprovalToken({ requestId: denied.id, action: BROWSER_ACTION, target: TARGET, sessionId: "session-explicitly-denied" }), /not approved/);

    const reusable = await createBrowserRequest(base);
    await fetch(`${base}/requests/${reusable.id}/approve`, { method: "POST" });
    const binding = { requestId: reusable.id, action: BROWSER_ACTION, target: TARGET, sessionId: "session-reuse" };
    const issued = issueBrowserApprovalToken(binding);
    assert.throws(() => consumeBrowserApprovalToken({ token: issued.token, action: BROWSER_ACTION, target: "https://www.youtube.com/results?search_query=other", sessionId: binding.sessionId }), /denied/);
    assert.throws(() => consumeBrowserApprovalToken({ token: issued.token, action: BROWSER_ACTION, target: TARGET, sessionId: "wrong-session" }), /denied/);
    assert.deepEqual(consumeBrowserApprovalToken({ token: issued.token, action: BROWSER_ACTION, target: TARGET, sessionId: binding.sessionId }), {
      requestId: reusable.id, target: TARGET, sessionId: binding.sessionId,
    });
    assert.throws(() => consumeBrowserApprovalToken({ token: issued.token, action: BROWSER_ACTION, target: TARGET, sessionId: binding.sessionId }), /denied/);
    assert.throws(() => issueBrowserApprovalToken(binding), /already used/);

    const revocable = await createBrowserRequest(base);
    await fetch(`${base}/requests/${revocable.id}/approve`, { method: "POST" });
    const revocableBinding = { requestId: revocable.id, action: BROWSER_ACTION, target: TARGET, sessionId: "session-revoked" };
    const revocableToken = issueBrowserApprovalToken(revocableBinding);
    assert.equal((await fetch(`${base}/requests/${revocable.id}/revoke`, { method: "POST" })).status, 200);
    assert.throws(() => consumeBrowserApprovalToken({ token: revocableToken.token, action: BROWSER_ACTION, target: TARGET, sessionId: revocableBinding.sessionId }), /denied/);

    const expiring = await createBrowserRequest(base);
    await fetch(`${base}/requests/${expiring.id}/approve`, { method: "POST" });
    const issuedAt = new Date();
    const expiringBinding = { requestId: expiring.id, action: BROWSER_ACTION, target: TARGET, sessionId: "session-expired", now: issuedAt };
    const expiringToken = issueBrowserApprovalToken(expiringBinding);
    assert.throws(() => consumeBrowserApprovalToken({ token: expiringToken.token, action: BROWSER_ACTION, target: TARGET, sessionId: expiringBinding.sessionId, now: new Date(issuedAt.getTime() + 91_000) }), /denied/);

    const expiredApproval = await createBrowserRequest(base, 30);
    await fetch(`${base}/requests/${expiredApproval.id}/approve`, { method: "POST" });
    assert.throws(() => issueBrowserApprovalToken({
      requestId: expiredApproval.id,
      action: BROWSER_ACTION,
      target: TARGET,
      sessionId: "session-approval-expired",
      now: new Date(Date.now() + 31_000),
    }), /not approved/);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

run().then(() => console.log("Permission policy checks passed.")).catch((error) => { console.error(error); process.exitCode = 1; });
