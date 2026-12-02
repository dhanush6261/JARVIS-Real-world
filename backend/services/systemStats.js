// services/systemStats.js
// -----------------------------------------------------------------------------
// CPU, memory, disk, battery, and temperature figures are read from the
// operating system. A missing or unsupported sensor is reported as null rather
// than a simulated value so the HUD never presents fake system data as real.
// -----------------------------------------------------------------------------

const os = require("os");
const si = require("systeminformation");

function ramUsagePercent() {
  const total = os.totalmem();
  const free = os.freemem();
  return Math.round(((total - free) / total) * 100);
}

function memorySnapshot() {
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  return {
    totalBytes,
    freeBytes,
    usedPercent: totalBytes > 0 ? Math.round(((totalBytes - freeBytes) / totalBytes) * 100) : null,
  };
}

function roundedNumber(value) {
  return Number.isFinite(value) ? Math.round(value) : null;
}

function networkStatus() {
  const interfaces = Object.values(os.networkInterfaces()).flat();
  const hasExternalInterface = interfaces.some(
    (iface) => iface && !iface.internal && (iface.family === "IPv4" || iface.family === "IPv6")
  );
  return hasExternalInterface ? "connected" : "unavailable";
}

async function readMetric(read, fallback = null) {
  try {
    return await read();
  } catch {
    return fallback;
  }
}

async function getFullStatus() {
  const [cpu, battery, temp, disks] = await Promise.all([
    readMetric(() => si.currentLoad()),
    readMetric(() => si.battery()),
    readMetric(() => si.cpuTemperature()),
    readMetric(() => si.fsSize(), []),
  ]);
  const primaryDisk = disks.find((disk) => Number.isFinite(disk.use));
  const hasBattery = battery?.hasBattery === true;

  const memory = memorySnapshot();
  return {
    cpu: roundedNumber(cpu?.currentLoad),
    ram: memory.usedPercent,
    ramTotalBytes: memory.totalBytes,
    ramFreeBytes: memory.freeBytes,
    disk: roundedNumber(primaryDisk?.use),
    network: networkStatus(),
    battery: hasBattery ? roundedNumber(battery.percent) : null,
    temperature: roundedNumber(temp?.main),
    power: hasBattery ? roundedNumber(battery.percent) : null,
    updatedAt: new Date().toISOString(),
  };
}

module.exports = {
  getFullStatus,
  memorySnapshot,
  ramUsagePercent,
};
