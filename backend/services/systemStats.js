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
const si = require("systeminformation");

function ramUsagePercent() {
  const total = os.totalmem();
  const free = os.freemem();
  return Math.round(((total - free) / total) * 100);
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

module.exports = {
  getFullStatus,
  ramUsagePercent
};