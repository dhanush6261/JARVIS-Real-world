// services/systemStats.js
// -----------------------------------------------------------------------------
// CPU and RAM figures are read from the real operating system via Node's
// built-in `os` module. Disk usage, battery and temperature aren't reliably
// available cross-platform without native bindings, so those are persisted in
// SQLite and "drift" by a small random amount on each read, which keeps them
// stable across requests (and across server restarts) instead of being
// re-randomized every poll.
// -----------------------------------------------------------------------------
const os = require("os");
const db = require("../db/database");
const si = require("systeminformation");

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function cpuLoadPercent() {
  // Average instantaneous load across all logical cores using the
  // /proc-free approach: compare idle vs total ticks for each cpu.
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    for (const type in cpu.times) total += cpu.times[type];
    idle += cpu.times.idle;
  }
  const usedPct = total > 0 ? 100 * (1 - idle / total) : 0;
  return Math.round(clamp(usedPct, 0, 100));
}

function ramUsagePercent() {
  const total = os.totalmem();
  const free = os.freemem();
  return Math.round(((total - free) / total) * 100);
}

function driftStoredStats() {
  const row = db.prepare("SELECT * FROM system_status WHERE id = 1").get();

  const nextDisk = clamp(row.disk_pct + (Math.random() - 0.5) * 1.2, 10, 95);
  const nextBattery = clamp(row.battery_pct - Math.random() * 0.15, 5, 100);
  const nextTemp = clamp(row.temp_c + (Math.random() - 0.5) * 1.5, 30, 75);

  db.prepare(
    `UPDATE system_status
     SET disk_pct = ?, battery_pct = ?, temp_c = ?, updated_at = ?
     WHERE id = 1`
  ).run(
    Math.round(nextDisk),
    Math.round(nextBattery),
    Math.round(nextTemp),
    new Date().toISOString()
  );

  return db.prepare("SELECT * FROM system_status WHERE id = 1").get();
}

async function getFullStatus() {
  const cpu = await si.currentLoad();
  const battery = await si.battery();
  const temp = await si.cpuTemperature();
  const disks = await si.fsSize();

  return {
    cpu: Math.round(cpu.currentLoad),
    ram: ramUsagePercent(),
    disk: disks.length ? Math.round(disks[0].use) : 0,
    network: "online",
    battery: battery.hasBattery ? battery.percent : 100,
    temperature: temp.main || 0,
    power: battery.hasBattery ? battery.percent : 100,
    updatedAt: new Date().toISOString()
  };
}

module.exports = { getFullStatus, cpuLoadPercent, ramUsagePercent };
