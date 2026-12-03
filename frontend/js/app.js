// js/app.js
// =============================================================================
// JARVIS Dashboard — frontend application
// Talks to the Express/SQLite backend at the same origin.
// Responsibilities:
//   • Reactor SVG ring + waveform construction
//   • Live clock (no API call needed)
//   • Periodic status polling  (/api/status every 3 s)
//   • Weather fetch on load    (/api/weather — cached 15 min server-side)
//   • Command list + click-to-run
//   • Module list + click-to-toggle
//   • Quick-access links
//   • Log panel (initial load + SSE live-stream for new entries)
//   • Settings fetch (user name)
//   • Toast notifications
// =============================================================================

const API = ""; // same origin; change to "http://localhost:3000" during dev if serving frontend separately

// Voice Recognition
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;
const recognition = SpeechRecognition ? new SpeechRecognition() : null;
const desktopVoice = window.jarvisDesktop || {
  setVoiceConsent: async (enabled) => ({ enabled }),
  openYouTube: async () => { throw new Error("YouTube opening is available only in the desktop app."); },
  openBrowserWorkspace: async () => { throw new Error("Browser workspace is available only in the desktop app."); },
};
let voiceEnabled = false;
let jarvisAwake = false;
let pendingVoiceAction = null;

if (recognition) {
  recognition.continuous = true;
  recognition.lang = "en-US";
  recognition.interimResults = false;
}

function speak(text) {
  console.log("JARVIS:", text);
  
  try {
    apiFetch("/api/logs", {
        method: "POST",
        body: JSON.stringify({
            message: text,
            source: "jarvis"
        })
    });
} catch (err) {
    console.error(err);
}

  const utterance = new SpeechSynthesisUtterance(text);

  utterance.rate = 0.95;
  utterance.pitch = 0.9;
  utterance.volume = 1;

  const voices = speechSynthesis.getVoices();
  const englishVoice = voices.find(
    v => v.lang.includes("en") && v.name.includes("Microsoft")
  );

  if (englishVoice) {
    utterance.voice = englishVoice;
  }

  speechSynthesis.speak(utterance);
}

/* ─────────────────────────── SVG helpers ─────────────────────────── */
const NS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}
function iconUse(id) {
  const svg = document.createElementNS(NS, "svg");
  const use = document.createElementNS(NS, "use");
  use.setAttribute("href", `#i-${id}`);
  svg.appendChild(use);
  return svg;
}

/* ─────────────────────────── Reactor ─────────────────────────── */
(function buildReactor() {
  // Tick ring — 24 ticks at radius 246–266 from centre (300,300)
  const tickGroup = document.getElementById("tickGroup");
  for (let i = 0; i < 24; i++) {
    const major = i % 6 === 0;
    const line = svgEl("line", {
      x1: "300", y1: (300 - 266).toFixed(1),
      x2: "300", y2: (300 - (major ? 246 : 256)).toFixed(1),
      stroke: "#4fd2ff",
      "stroke-width": major ? "1.6" : "1",
      opacity: major ? ".8" : ".4",
      transform: `rotate(${i * 15} 300 300)`,
    });
    tickGroup.appendChild(line);
  }

  // Helper: build a ring of N radial rectangular segments
  function buildSegRing(groupId, count, r1, r2, colorA, colorB, wFactor) {
    const group = document.getElementById(groupId);
    const w = (2 * Math.PI * ((r1 + r2) / 2) / count) * wFactor;
    for (let i = 0; i < count; i++) {
      const rect = svgEl("rect", {
        x: (300 - w / 2).toFixed(1),
        y: (300 - r2).toFixed(1),
        width: w.toFixed(1),
        height: (r2 - r1).toFixed(1),
        rx: "1.5",
        fill: i % 2 === 0 ? colorA : colorB,
        opacity: i % 2 === 0 ? "0.95" : "0.55",
        transform: `rotate(${i * (360 / count)} 300 300)`,
      });
      group.appendChild(rect);
    }
  }
  buildSegRing("segOuterGroup", 16, 206, 246, "#bdf3ff", "#2fa9d6", 0.26);
  buildSegRing("segInnerGroup", 12, 116, 172, "#eafcff", "#4fd2ff", 0.3);
})();

/* ─────────────────────────── Waveform ─────────────────────────── */
(function buildWaveform() {
  const svg = document.getElementById("waveSvg");
  const cx = 350, cy = 85, rx = 270, ry = 56;
  const count = 88;

  // Faint ellipse track
  svg.appendChild(svgEl("ellipse", {
    cx, cy, rx, ry, fill: "none", stroke: "#1f6f8f", "stroke-width": "1", opacity: ".4",
  }));

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const ex = Math.cos(angle), ey = Math.sin(angle);
    const px = cx + rx * ex, py = cy + ry * ey;
    let nx = ex / rx, ny = ey / ry;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl; ny /= nl;
    const h = 7 + Math.random() * 13;
    const line = svgEl("line", {
      x1: px.toFixed(1), y1: py.toFixed(1),
      x2: (px + nx * h).toFixed(1), y2: (py + ny * h).toFixed(1),
      stroke: Math.random() > 0.5 ? "#7fe3ff" : "#2fa9d6",
      "stroke-width": "2.1",
      "stroke-linecap": "round",
      class: "wf-bar",
    });
    line.style.transformOrigin = `${px.toFixed(1)}px ${py.toFixed(1)}px`;
    line.style.animationDuration = (0.6 + Math.random() * 0.9).toFixed(2) + "s";
    line.style.animationDelay = (Math.random() * 1.2).toFixed(2) + "s";
    svg.appendChild(line);
  }
})();

/* ─────────────────────────── Live Clock ─────────────────────────── */
const MONTHS = ["JANUARY","FEBRUARY","MARCH","APRIL","MAY","JUNE","JULY","AUGUST","SEPTEMBER","OCTOBER","NOVEMBER","DECEMBER"];
const DAYS   = ["SUNDAY","MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY"];
function pad(n) { return String(n).padStart(2, "0"); }

function tickClock() {
  const now = new Date();
  let h = now.getHours();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  document.getElementById("timeMain").textContent = `${pad(h)}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  document.getElementById("timeAmPm").textContent = ampm;
  document.getElementById("dayName").textContent = DAYS[now.getDay()];
  document.getElementById("fullDate").textContent = `${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`;
}
tickClock();
setInterval(tickClock, 1000);

/* ─────────────────────────── Toast ─────────────────────────── */
let toastWrap = document.querySelector(".toast-wrap");
if (!toastWrap) {
  toastWrap = document.createElement("div");
  toastWrap.className = "toast-wrap";
  document.body.appendChild(toastWrap);
}
function toast(msg, duration = 3000) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  toastWrap.appendChild(el);
  setTimeout(() => el.remove(), duration);
}

/* ─────────────────────────── API helpers ─────────────────────────── */
async function apiFetch(path, opts = {}) {
  const res = await fetch(API + path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

/* ─────────────────────────── Connection indicator ─────────────────────────── */
const connDot = document.getElementById("connIndicator");
function setConn(online) {
  connDot.className = "conn-indicator " + (online ? "online" : "offline");
  connDot.title = online ? "Backend: connected" : "Backend: unreachable";
}

/* ─────────────────────────── System Status polling ─────────────────────────── */
function colorForPct(pct, reverse = false) {
  if (reverse) {
    if (pct < 20) return "danger";
    if (pct < 40) return "warn";
    return "";
  }
  if (pct > 85) return "danger";
  if (pct > 65) return "warn";
  return "";
}

function updateStatusUI(data) {
  const set = (id, val, cls) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = val;
    el.className = "value " + (cls || "");
  };
  const hasNumber = (value) => Number.isFinite(value);
  const percent = (value) => hasNumber(value) ? value + "%" : "N/A";
  set("cpuVal", percent(data.cpu), hasNumber(data.cpu) ? colorForPct(data.cpu) : "");
  set("ramVal", percent(data.ram), hasNumber(data.ram) ? colorForPct(data.ram) : "");
  set("diskVal", percent(data.disk), hasNumber(data.disk) ? colorForPct(data.disk) : "");
  const connected = data.network === "connected";
  set("netVal", connected ? "Connected" : "Unavailable", connected ? "online" : "");
  set("battVal", percent(data.battery), hasNumber(data.battery) ? colorForPct(data.battery, true) : "");
  set("tempVal", hasNumber(data.temperature) ? data.temperature + "°C" : "N/A", hasNumber(data.temperature) ? colorForPct(data.temperature > 70 ? 90 : data.temperature > 55 ? 70 : 0) : "");
  document.getElementById("powerVal").textContent = percent(data.power);
}

async function pollStatus() {
  try {
    const data = await apiFetch("/api/status");
    updateStatusUI(data);
    setConn(true);
  } catch {
    setConn(false);
  }
}
pollStatus();
setInterval(pollStatus, 3000);

/* ─────────────────────────── Settings (user name) ─────────────────────────── */
async function loadSettings() {
  try {
    const data = await apiFetch("/api/settings");
    if (data.user_name) {
      document.getElementById("userName").textContent = data.user_name;
    }
  } catch { /* silently fail */ }
}
loadSettings();

/* ─────────────────────────── Weather ─────────────────────────── */
async function loadWeather() {
  try {
    const data = await apiFetch("/api/weather");
    const temp = data.temp != null ? Math.round(data.temp) : "--";
    document.getElementById("weatherTemp").innerHTML = `${temp}&deg;<span style="font-size:16px;">C</span>`;
    document.getElementById("weatherDesc").textContent = data.description || "--";
    document.getElementById("weatherLoc").textContent = data.location || "--";
  } catch {
    document.getElementById("weatherDesc").textContent = "Unavailable";
  }
}
loadWeather();
setInterval(loadWeather, 15 * 60 * 1000); // re-fetch every 15 min

/* ─────────────────────────── Commands ─────────────────────────── */
async function loadCommands() {
  try {
    const cmds = await apiFetch("/api/commands");
    const list = document.getElementById("commandsList");
    list.innerHTML = "";
    cmds.forEach(cmd => {
      const item = document.createElement("div");
      item.className = "cmd-item";
      item.dataset.id = cmd.id;

      const icon = iconUse(cmd.icon);
      const label = document.createElement("span");
      label.textContent = cmd.name;
      const arrow = iconUse("arrow");
      arrow.classList.add("arrow");

      item.appendChild(icon);
      item.appendChild(label);
      item.appendChild(arrow);
      list.appendChild(item);

      item.addEventListener("click", () => runCommand(cmd.id, item, cmd.name));
    });
  } catch {
    document.getElementById("commandsList").innerHTML = '<div class="cmd-item" style="color:var(--text-faint)">Unavailable</div>';
  }
}

async function runCommand(id, el, name) {
  if (el.classList.contains("running")) return;
  el.classList.add("running");
  try {
    await apiFetch(`/api/commands/${id}/run`, { method: "POST" });
    toast(`▶ ${name}`);
  } catch {
    toast(`⚠ ${name} failed`);
  } finally {
    setTimeout(() => el.classList.remove("running"), 700);
  }
}
loadCommands();

/* ─────────────────────────── Modules ─────────────────────────── */
async function loadModules() {
  try {
    const mods = await apiFetch("/api/modules");
    const list = document.getElementById("modulesList");
    list.innerHTML = "";
    mods.forEach(mod => {
      const wrap = document.createElement("div");
      wrap.className = "mod-icon" + (mod.active ? "" : " inactive");
      wrap.dataset.id = mod.id;
      wrap.title = mod.active ? `${mod.name} — click to deactivate` : `${mod.name} — click to activate`;

      const circle = document.createElement("div");
      circle.className = "circle";
      circle.appendChild(iconUse(mod.icon));

      const lbl = document.createElement("span");
      lbl.className = "lbl";
      lbl.textContent = mod.name;

      wrap.appendChild(circle);
      wrap.appendChild(lbl);
      list.appendChild(wrap);

      wrap.addEventListener("click", () => toggleModule(mod.id, wrap));
    });
  } catch { /* silently fail */ }
}

async function toggleModule(id, el) {
  try {
    const updated = await apiFetch(`/api/modules/${id}/toggle`, { method: "POST" });
    el.classList.toggle("inactive", !updated.active);
    el.title = updated.active ? `${updated.name} — click to deactivate` : `${updated.name} — click to activate`;
  } catch {
    toast("⚠ Module toggle failed");
  }
}
loadModules();

/* ─────────────────────────── Quick Access ─────────────────────────── */
async function loadQuickAccess() {
  try {
    const items = await apiFetch("/api/quick-access");
    const list = document.getElementById("quickAccessList");
    list.innerHTML = "";
    items.forEach(item => {
      const a = document.createElement("button");
      a.className = "qa-icon";
      a.type = "button";
      a.title = `Request approval to open ${item.name} in the visible workspace`;

      const circle = document.createElement("div");
      circle.className = "circle";
      circle.appendChild(iconUse(item.icon));

      const lbl = document.createElement("span");
      lbl.className = "lbl";
      lbl.textContent = item.name;

      a.appendChild(circle);
      a.appendChild(lbl);
      list.appendChild(a);
      a.addEventListener("click", () => requestBrowserWorkspace(item));
    });
  } catch { /* silently fail */ }
}
loadQuickAccess();

/* ───────────────────── Visible browser workspace ───────────────────── */
let pendingBrowserWorkspace = null;
const browserWorkspacePanel = document.getElementById("browserWorkspacePanel");
const browserWorkspaceDescription = document.getElementById("browserWorkspaceDescription");
const BROWSER_WORKSPACE_HOSTS = new Set(["youtube.com", "www.youtube.com", "google.com", "www.google.com", "maps.google.com"]);

async function requestBrowserWorkspace(item) {
  try {
    const url = new URL(item.url);
    if (url.protocol !== "https:" || !BROWSER_WORKSPACE_HOSTS.has(url.hostname)) {
      toast("This shortcut needs the upcoming sensitive-browser controls.");
      return;
    }
    item = { ...item, url: url.toString() };
  } catch { return; }
  try {
    const request = await apiFetch("/api/permissions/requests", {
      method: "POST",
      body: JSON.stringify({ capability: "browser", operation: `Browse ${item.url}` }),
    });
    pendingBrowserWorkspace = { item, request };
    browserWorkspaceDescription.textContent = `Open ${item.name} in JARVIS's visible browser workspace? It stays inside the desktop window and can be closed with Esc.`;
    browserWorkspacePanel.hidden = false;
  } catch { toast("Could not prepare the browser approval request."); }
}

/* ─────────────────────────── Logs ─────────────────────────── */
const MAX_LOG_ROWS = 20;
let logEl = document.getElementById("logsList");

function fmtLogTime(isoStr) {
  const d = new Date(isoStr);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function appendLogRow(entry, animate = false) {
  const isLive = ["Listening", "Awaiting", "listening", "awaiting"].some(w => entry.message.includes(w));
  const row = document.createElement("div");
  row.className = "log-row" + (isLive ? " live" : "") + (animate ? " new" : "");

  const t = document.createElement("span");
  t.className = "t";
  t.textContent = fmtLogTime(entry.created_at);

  const m = document.createElement("span");
  m.className = "m";
  if (isLive) {
    const dot = document.createElement("span");
    dot.className = "dot";
    m.appendChild(dot);
  }
  m.appendChild(document.createTextNode(entry.message));

  row.appendChild(t);
  row.appendChild(m);
  logEl.appendChild(row);

  // Keep only the last MAX_LOG_ROWS entries visible
  while (logEl.children.length > MAX_LOG_ROWS) {
    logEl.removeChild(logEl.firstChild);
  }
  logEl.scrollTop = logEl.scrollHeight;
}

async function loadLogs() {
  try {
    const logs = await apiFetch("/api/logs?limit=12");
    logEl.innerHTML = "";
    logs.forEach(entry => appendLogRow(entry, false));
  } catch { /* silently fail */ }
}
loadLogs();

/* Live log stream via SSE */
function connectSSE() {
  const es = new EventSource(API + "/api/logs/stream");
  es.onopen = () => setConn(true);
  es.onmessage = (e) => {
    try {
      const payload = JSON.parse(e.data);
      if (payload.type === "log" && payload.entry) {
        appendLogRow(payload.entry, true);
      }
    } catch { /* ignore malformed frames */ }
  };
  es.onerror = () => {
    setConn(false);
    es.close();
    setTimeout(connectSSE, 5000); // reconnect after 5 s
  };
}
connectSSE();

/* ─────────────────────────── Consent-first wake word ─────────────────────────── */
const micBtn = document.getElementById("micBtn");
const micToggleBtn = document.getElementById("micToggleBtn");
const voiceStatus = document.getElementById("voiceStatus");
const voiceConsentPanel = document.getElementById("voiceConsentPanel");
const voiceActionPanel = document.getElementById("voiceActionPanel");
const voiceActionTitle = document.getElementById("voiceActionTitle");
const voiceActionDescription = document.getElementById("voiceActionDescription");

function setVoiceStatus(text) {
  voiceStatus.textContent = text;
  micBtn.title = text;
  micToggleBtn.title = text;
  micToggleBtn.textContent = voiceEnabled ? "🎤 ON" : "🎤 OFF";
  micToggleBtn.classList.toggle("off", !voiceEnabled);
}

function startRecognition() {
  if (!recognition || !voiceEnabled) return;
  try { recognition.start(); } catch { /* Recognition is already starting. */ }
}

async function disableWakeWord() {
  voiceEnabled = false;
  jarvisAwake = false;
  await desktopVoice.setVoiceConsent(false);
  recognition?.stop();
  setVoiceStatus("MIC OFF — CLICK TO ENABLE");
}

async function enableWakeWord() {
  if (!recognition) {
    setVoiceStatus("SPEECH RECOGNITION UNSUPPORTED");
    toast("Speech recognition is unavailable in this browser.");
    return;
  }
  try {
    await desktopVoice.setVoiceConsent(true);
    voiceEnabled = true;
    jarvisAwake = false;
    voiceConsentPanel.hidden = true;
    setVoiceStatus("WAKE WORD MODE — ASLEEP");
    startRecognition();
  } catch {
    await disableWakeWord();
    toast("Microphone permission was not granted.");
  }
}

function requestVoiceAction(title, description, action) {
  pendingVoiceAction = action;
  voiceActionTitle.textContent = title;
  voiceActionDescription.textContent = description;
  voiceActionPanel.hidden = false;
}

function queueYouTubeSearch(query) {
  const url = new URL("https://www.youtube.com/results");
  if (query) url.searchParams.set("search_query", query);
  requestVoiceAction(
    "Open YouTube?",
    query ? `Open YouTube search results for “${query}”? You choose any video and playback manually.` : "Open YouTube in your default browser?",
    () => desktopVoice.openYouTube(url.toString())
  );
  speak("I can open YouTube after you approve it on screen, sir.");
}

async function handleVoiceTranscript(transcript) {
  const command = VoiceCommands.parseVoiceCommand(transcript);
  if (command.type === "wake") {
    jarvisAwake = true;
    setVoiceStatus("WAKE WORD MODE — AWAKE");
    speak(`Hello sir. ${VoiceCommands.greetingForHour(new Date().getHours())}. How can I help you?`);
    return;
  }
  if (command.type === "sleep") {
    jarvisAwake = false;
    setVoiceStatus("WAKE WORD MODE — ASLEEP");
    speak("Going to sleep, sir. Say Hey JARVIS wake up when you need me.");
    return;
  }
  if (!jarvisAwake) return;
  if (command.type === "youtube-search") {
    queueYouTubeSearch(command.query);
    return;
  }
  speak("I heard you, sir. That action is not enabled yet and will require a separate permission-controlled skill.");
}

function toggleWakeWordMode() {
  if (voiceEnabled) disableWakeWord();
  else voiceConsentPanel.hidden = false;
}

micBtn.addEventListener("click", toggleWakeWordMode);
micToggleBtn.addEventListener("click", toggleWakeWordMode);
document.getElementById("voiceEnableBtn").addEventListener("click", enableWakeWord);
document.getElementById("voiceCancelBtn").addEventListener("click", () => { voiceConsentPanel.hidden = true; });
document.getElementById("voiceActionApprove").addEventListener("click", async () => {
  const action = pendingVoiceAction;
  pendingVoiceAction = null;
  voiceActionPanel.hidden = true;
  if (!action) return;
  try { await action(); toast("Opened in your default browser."); } catch { toast("The approved action could not be opened."); }
});
document.getElementById("voiceActionCancel").addEventListener("click", () => {
  pendingVoiceAction = null;
  voiceActionPanel.hidden = true;
  speak("Cancelled, sir.");
});
document.getElementById("browserWorkspaceApprove").addEventListener("click", async () => {
  const pending = pendingBrowserWorkspace;
  pendingBrowserWorkspace = null;
  browserWorkspacePanel.hidden = true;
  if (!pending) return;
  try {
    await apiFetch(`/api/permissions/requests/${pending.request.id}/approve`, { method: "POST" });
    await desktopVoice.openBrowserWorkspace(pending.item.url, pending.request.id);
  } catch { toast("The browser workspace could not be opened."); }
});
document.getElementById("browserWorkspaceCancel").addEventListener("click", async () => {
  const pending = pendingBrowserWorkspace;
  pendingBrowserWorkspace = null;
  browserWorkspacePanel.hidden = true;
  if (!pending) return;
  try { await apiFetch(`/api/permissions/requests/${pending.request.id}/deny`, { method: "POST" }); } catch { /* request expires safely */ }
});

if (recognition) {
  recognition.onstart = () => setVoiceStatus(jarvisAwake ? "WAKE WORD MODE — AWAKE" : "WAKE WORD MODE — ASLEEP");
  recognition.onresult = (event) => {
    const lastResult = event.results[event.results.length - 1];
    if (lastResult?.isFinal) handleVoiceTranscript(lastResult[0].transcript);
  };
  recognition.onerror = (event) => {
    if (["not-allowed", "service-not-allowed"].includes(event.error)) disableWakeWord();
    else toast(`Voice recognition error: ${event.error}`);
  };
  recognition.onend = () => {
    if (voiceEnabled) setTimeout(startRecognition, 300);
  };
} else {
  setVoiceStatus("SPEECH RECOGNITION UNSUPPORTED");
}
