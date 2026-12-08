// Workforce (WFM) features that run entirely in the browser.
// Reads INTERVALS and the WFM fields on AGENTS (data.js).
// CSV import reads a file on this computer. Nothing is sent to a server.

let dataSource = "Sample data";
let viewTz = TIMEZONE; // the time zone the interval times are shown in. The data itself is in Johannesburg time.

// Moves an HH:MM time from Johannesburg time into the chosen zone.
function shiftTime(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  const delta = tzOffsetMin(viewTz) - tzOffsetMin(TIMEZONE);
  const t = (((h * 60 + m + delta) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

// Fills the "Show times in" list once: Johannesburg first, then each client's zone.
function fillTzSelect() {
  const sel = document.getElementById("tzSelect");
  if (sel.options.length) return;
  const zones = new Map([[TIMEZONE, "Johannesburg"]]);
  Object.values(LOCATIONS).forEach(l => { if (!zones.has(l.tz)) zones.set(l.tz, l.city); });
  zones.forEach((city, tz) => sel.add(new Option(`${city} (${tzLabel(tz)})`, tz)));
  sel.value = viewTz;
}

function setMsg(text, kind = "") {
  const el = document.getElementById("importMsg");
  el.textContent = text;
  el.className = "msg " + kind;
  el.hidden = !text;
}

function renderStamp() {
  document.getElementById("stamp").textContent = `Showing: ${dataSource}`;
}

function lastActualIndex() {
  let last = -1;
  INTERVALS.forEach((iv, i) => { if (iv.actual !== null) last = i; });
  return last;
}

function renderWfmKpis() {
  const past = INTERVALS.filter(i => i.actual !== null);
  const fc = past.reduce((s, i) => s + i.forecast, 0);
  const ac = past.reduce((s, i) => s + i.actual, 0);
  const accuracy = fc ? Math.max(0, Math.round((1 - Math.abs(ac - fc) / fc) * 100)) : 0;
  const humans = AGENTS.filter(a => a.type === "human");
  const occ = Math.round(avg(humans.map(a => a.occupancy)));
  const adh = Math.round(avg(humans.map(a => a.adherence)));
  const shr = Math.round(avg(humans.map(a => a.shrinkage)));
  const short = past.filter(i => i.loggedIn < i.required).length;
  const kpi = (label, v, unit = "", alert = false) =>
    `<div class="kpi ${alert ? "alert" : ""}"><span>${label}</span><b>${v}<small>${unit}</small></b></div>`;
  document.getElementById("wfmKpis").innerHTML =
    kpi("Forecast accuracy", past.length ? accuracy : "n/a", past.length ? "%" : "") +
    kpi("Occupancy", occ, "%") +
    kpi("Schedule adherence", adh, "%", adh < 90) +
    kpi("Shrinkage", shr, "%") +
    kpi("Short intervals", short, `of ${past.length}`, short > 0);
}

function drawTimeChart(svgId, lines) {
  const svg = document.getElementById(svgId);
  const W = 820, H = 360, L = 48, R = 110, T = 16, B = 36;
  const n = INTERVALS.length;
  const vals = lines.flatMap(l => l.values).filter(v => v !== null);
  // Round up to a multiple of 4 so the four gridline steps are whole numbers.
  const max = Math.max(4, Math.ceil(Math.max(0, ...vals) / 4) * 4);
  const x = i => L + (i * (W - L - R)) / Math.max(1, n - 1);
  const y = v => H - B - (v / max) * (H - T - B);

  let g = "";
  for (let k = 0; k <= 4; k++) {
    const v = (max / 4) * k;
    g += `<line class="grid-line" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>`;
    g += `<text x="${L - 10}" y="${y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`;
  }
  g += `<line class="axis" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>`;
  INTERVALS.forEach((iv, i) => {
    if (i % 8 === 0) g += `<text x="${x(i)}" y="${H - 12}" text-anchor="middle">${shiftTime(iv.time)}</text>`;
  });

  const nowIdx = lastActualIndex();
  if (nowIdx >= 0) {
    g += `<line class="now" x1="${x(nowIdx)}" x2="${x(nowIdx)}" y1="${T}" y2="${H - B}"/>`;
    g += `<text x="${x(nowIdx) + 6}" y="${T + 12}">now</text>`;
  }

  const labels = [];
  lines.forEach(l => {
    const pts = l.values.map((v, i) => (v === null ? null : [x(i), y(v)])).filter(Boolean);
    if (!pts.length) return;
    const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    g += `<path class="line" d="${d}" stroke="${l.color}"${l.dashed ? ' stroke-dasharray="6 4"' : ""}/>`;
    const last = pts[pts.length - 1];
    labels.push({ x: last[0] + 10, y: last[1] + 4, color: l.color, text: l.label });
  });
  // Lines that end at the same height would print their labels on top of each other, so push neighbours apart.
  labels.sort((a, b) => a.y - b.y);
  for (let k = 1; k < labels.length; k++) if (labels[k].y - labels[k - 1].y < 14) labels[k].y = labels[k - 1].y + 14;
  labels.forEach(lb => { g += `<text class="end-label" x="${lb.x}" y="${lb.y}" style="fill:${lb.color}">${esc(lb.text)}</text>`; });
  setSvg(svg, g);
}

function renderGaps() {
  const rows = INTERVALS
    .map(iv => ({ ...iv, short: iv.loggedIn === null ? null : iv.required - iv.loggedIn }))
    .filter(r => r.short !== null && r.short > 0);
  document.getElementById("gaps").innerHTML = rows.length
    ? `<div class="tbl-wrap" tabindex="0"><table class="gap-table"><thead><tr><th scope="col">Interval</th><th scope="col">Forecast</th><th scope="col">Required</th><th scope="col">Logged in</th><th scope="col">Short by</th></tr></thead>
       <tbody>${rows.map(r => `<tr><td>${shiftTime(r.time)}</td><td>${r.forecast}</td><td>${r.required}</td><td>${r.loggedIn}</td><td class="short">${r.short}</td></tr>`).join("")}</tbody></table></div>`
    : `<p class="esc-empty">No short-staffed intervals so far.</p>`;
}

function renderWfm() {
  fillTzSelect();
  renderWfmKpis();
  drawTimeChart("forecastChart", [
    { label: "Forecast", color: "#8A8F7A", dashed: true, values: INTERVALS.map(i => i.forecast) },
    { label: "Actual", color: "#F15519", values: INTERVALS.map(i => i.actual) }
  ]);
  drawTimeChart("staffChart", [
    { label: "Required", color: "#F15519", dashed: true, values: INTERVALS.map(i => i.required) },
    { label: "Scheduled", color: "#8A8F7A", values: INTERVALS.map(i => i.scheduled) },
    { label: "Logged in", color: "#6AA10A", values: INTERVALS.map(i => i.loggedIn) }
  ]);
  renderGaps();
  document.getElementById("wfmSource").textContent =
    `15-minute intervals${viewTz === TIMEZONE ? " in South African time (SAST)" : `, shown in ${tzLabel(viewTz)} (staff still work Johannesburg shifts)`}. Source: ${dataSource}.`;
  renderStamp();
}

// CSV import. Expected header: time,forecast,actual,required,scheduled,loggedin
function parseIntervalCsv(text) {
  // Excel saves CSV with a hidden byte-order mark that would break the first header name.
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) throw new Error("The file needs a header row and at least one interval.");
  const header = lines[0].toLowerCase().split(",").map(h => h.trim());
  const required = ["time", "forecast", "required", "scheduled"];
  const missing = required.filter(k => !header.includes(k));
  if (missing.length) throw new Error("Missing columns: " + missing.join(", ") + ".");
  const col = k => header.indexOf(k);
  const num = (v, line) => {
    if (v === undefined || v === "") return null;
    const n = Number(v);
    if (Number.isNaN(n)) throw new Error(`Line ${line}: "${v}" is not a number.`);
    return n;
  };
  return lines.slice(1).map((ln, k) => {
    const line = k + 2;
    const c = ln.split(",").map(s => s.trim());
    const time = c[col("time")];
    if (!/^\d{2}:\d{2}$/.test(time || "")) throw new Error(`Line ${line}: time must look like 08:15.`);
    return {
      time,
      forecast: num(c[col("forecast")], line),
      required: num(c[col("required")], line),
      scheduled: num(c[col("scheduled")], line),
      actual: col("actual") >= 0 ? num(c[col("actual")], line) : null,
      loggedIn: col("loggedin") >= 0 ? num(c[col("loggedin")], line) : null
    };
  });
}

// The visible button opens the hidden file chooser, so the import can be reached with the keyboard.
document.getElementById("csvButton").addEventListener("click", () => document.getElementById("csvFile").click());

document.getElementById("csvFile").addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  setMsg(`Reading ${file.name}…`);
  const reader = new FileReader();
  reader.onerror = () => setMsg("Could not read that file.", "error");
  reader.onload = () => {
    try {
      const rows = parseIntervalCsv(String(reader.result));
      INTERVALS = rows;
      dataSource = "Imported: " + file.name;
      renderWfm();
      saveIntervals(rows).then(saved => setMsg(
        `Loaded ${rows.length} intervals from ${file.name}${saved ? " and saved them to MongoDB" : (window.API_ONLINE ? ". Could not save them to MongoDB" : ". Not saved, because the backend is not running")}.`,
        saved || !window.API_ONLINE ? "ok" : "error"));
    } catch (err) {
      setMsg(err.message, "error");
    }
  };
  reader.readAsText(file);
  e.target.value = "";
});

document.getElementById("csvTemplate").addEventListener("click", e => {
  e.preventDefault();
  const rows = ["time,forecast,actual,required,scheduled,loggedin", "08:00,30,28,4,2,2", "08:15,34,,4,2,2"];
  const blob = new Blob([rows.join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "interval-template.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

// Where the interval numbers come from, in order: MongoDB (when the backend is running), then intervals.csv, then built-in sample data.
// Only intervals up to the current Johannesburg time keep their actual and logged-in numbers.
const untilNow = rows => rows.map((r, i) => (i <= NOW_INTERVAL ? r : { ...r, actual: null, loggedIn: null }));

async function saveIntervals(rows) {
  if (!window.API_ONLINE) return false;
  try {
    const res = await fetch(window.API_BASE + "/api/intervals", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows }) });
    return res.ok;
  } catch (err) { return false; }
}

async function loadDefaultIntervals() {
  if (window.API_ONLINE) {
    try {
      const res = await fetch(window.API_BASE + "/api/intervals", { cache: "no-store" });
      const rows = res.ok ? await res.json() : [];
      if (rows.length) { INTERVALS = untilNow(rows); dataSource = "MongoDB"; return "MongoDB"; }
    } catch (err) { /* fall through to the file */ }
  }
  try {
    const res = await fetch("intervals.csv", { cache: "no-cache" });
    if (!res.ok) throw new Error("not found");
    INTERVALS = untilNow(parseIntervalCsv(await res.text()));
    dataSource = "intervals.csv";
    return "intervals.csv";
  } catch (err) {
    INTERVALS = buildIntervals();
    dataSource = "Sample data";
    return "";
  }
}

document.getElementById("resetData").addEventListener("click", async () => {
  // Put the numbers from intervals.csv back, in MongoDB too when it is running.
  let fromFile = false;
  try {
    const res = await fetch("intervals.csv", { cache: "no-cache" });
    if (res.ok) { const rows = parseIntervalCsv(await res.text()); fromFile = true; await saveIntervals(rows); }
  } catch (err) { /* handled below */ }
  const source = await loadDefaultIntervals();
  setMsg(fromFile ? `Default data restored from intervals.csv (now showing ${source}).` : "Could not read intervals.csv, so the built-in sample data is shown.", fromFile ? "ok" : "error");
  renderWfm();
});

document.getElementById("tzSelect").addEventListener("change", e => {
  viewTz = e.target.value;
  renderWfm();
});

renderWfm();