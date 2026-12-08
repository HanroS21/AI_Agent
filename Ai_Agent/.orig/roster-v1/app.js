// Rendering and interaction. Data comes from data.js.

const LABEL = { handling: "Handling", available: "Available", paused: "Paused", offline: "Offline" };
const COLOR = { handling: "#0F7C7A", available: "#2B5C8A", paused: "#D9962B", offline: "#8A98A0" };
const ORDER = ["handling", "available", "paused", "offline"];

const roster = document.getElementById("roster");
const none = document.getElementById("none");
const search = document.getElementById("search");
const statusSelect = document.getElementById("statusSelect");
const typeSelect = document.getElementById("typeSelect");
const chartPick = new Set(AGENTS.filter(a => a.status === "handling").slice(0, 4).map(a => a.id));

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const fmtHour = h => `${String(h).padStart(2, "0")}:00`;
const avg = arr => (arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0);

// Builds SVG nodes in the SVG namespace, so charts draw in every browser and viewer.
function setSvg(el, markup) {
  const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`, "image/svg+xml");
  if (doc.querySelector("parsererror")) { console.error("Chart markup could not be read."); return; }
  el.replaceChildren(...Array.from(doc.documentElement.childNodes, n => document.importNode(n, true)));
}


function counts() {
  const c = { all: AGENTS.length, handling: 0, available: 0, paused: 0, offline: 0 };
  AGENTS.forEach(a => c[a.status]++);
  return c;
}

function animateBars(selector) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.querySelectorAll(selector).forEach(i => i.style.width = i.dataset.w + "%");
  }));
}

/* ---------- Menu ---------- */
function renderMenu() {
  const c = counts();
  document.getElementById("availCount").textContent = c.available;
  document.getElementById("availBreak").textContent =
    `of ${c.all} agents · ${c.handling} handling · ${ESCALATIONS.length} escalations waiting`;
  document.getElementById("split").innerHTML = ORDER.map(s =>
    `<i style="width:${(c[s] / c.all) * 100}%;background:${COLOR[s]}" title="${LABEL[s]}: ${c[s]}"></i>`
  ).join("");
}

/* ---------- Live KPIs ---------- */
function renderKpis() {
  const ai = AGENTS.filter(a => a.type === "ai");
  const serviceLevel = Math.round(avg(QUEUES.map(q => q.sl)));
  const aht = avg(AGENTS.map(a => a.aht));
  const fcr = Math.round(avg(AGENTS.map(a => a.fcr)));
  const containment = Math.round(avg(ai.map(a => a.containment)));
  const kpi = (label, v, unit = "", alert = false) =>
    `<div class="kpi ${alert ? "alert" : ""}"><span>${label}</span><b>${v}<small>${unit}</small></b></div>`;
  document.getElementById("kpis").innerHTML =
    kpi("Service level", serviceLevel, "%") +
    kpi("Escalations waiting", ESCALATIONS.length, "", ESCALATIONS.length > 2) +
    kpi("Average handle time", aht.toFixed(1), "min") +
    kpi("First-contact resolution", fcr, "%") +
    kpi("AI containment", containment, "%");
}

/* ---------- Escalations ---------- */
function renderEscalations() {
  const list = [...ESCALATIONS].sort((a, b) => b.waitSec - a.waitSec);
  document.getElementById("escalations").innerHTML = list.length
    ? list.map(e => `
      <li class="${e.waitSec > 180 ? "long" : ""}">
        <span><strong>${esc(e.id)}</strong> · ${esc(e.channel)} · ${esc(e.skill)}</span>
        <span class="wait">${mmss(e.waitSec)}</span>
        <small>From ${esc(e.from)}: ${esc(e.reason)}</small>
      </li>`).join("")
    : `<li class="esc-none"><span class="esc-empty">No escalations are waiting.</span></li>`;
}

/* ---------- Channels ---------- */
function renderChannels() {
  const max = Math.max(...CHANNELS.map(c => c.n));
  const total = CHANNELS.reduce((s, c) => s + c.n, 0);
  const cols = ["#0F7C7A", "#2B5C8A", "#6C8E3B"];
  document.getElementById("channels").innerHTML = CHANNELS.map((c, i) => `
    <li>
      <span class="rank-name">${esc(c.name)}</span>
      <div class="rank-bar" role="progressbar" aria-label="${esc(c.name)} volume" aria-valuenow="${c.n}" aria-valuemin="0" aria-valuemax="${max}">
        <i data-w="${(c.n / max) * 100}" style="background:${cols[i % cols.length]}"></i>
      </div>
      <span class="rank-val">${c.n.toLocaleString()}<small>${Math.round((c.n / total) * 100)}% of contacts</small></span>
    </li>`).join("");
  animateBars("#channels .rank-bar i");
}

/* ---------- Queues ---------- */
function renderQueues() {
  document.getElementById("queues").innerHTML = QUEUES.map(q => {
    const staffed = AGENTS.filter(a => a.skill === q.skill && (a.status === "handling" || a.status === "available")).length;
    const slColor = q.sl >= 80 ? "var(--teal)" : q.sl >= 75 ? "var(--amber)" : "var(--red)";
    return `<li>
      <span><strong>${esc(q.skill)}</strong></span>
      <span>${q.waiting}</span>
      <span>${q.waiting ? mmss(q.longestSec) : "—"}</span>
      <span class="sl-bar"><span class="sl-track"><i data-w="${q.sl}" style="background:${slColor}"></i></span><span>${q.sl}%</span></span>
      <span>${staffed}</span>
    </li>`;
  }).join("");
  animateBars("#queues .sl-track i");
}

/* ---------- Line chart ---------- */
function renderChips() {
  document.getElementById("chips").innerHTML = AGENTS.map(a => `
    <button type="button" class="chip" data-id="${a.id}" aria-pressed="${chartPick.has(a.id)}">
      <i style="background:${a.color}"></i>${esc(a.name)}
    </button>`).join("");
}

function renderLine() {
  const svg = document.getElementById("lineChart");
  const W = 820, H = 360, L = 48, R = 100, T = 16, B = 38;
  const picked = AGENTS.filter(a => chartPick.has(a.id));
  const peak = Math.max(4, ...picked.flatMap(a => a.history));
  const max = Math.ceil(peak / 4) * 4;
  const x = i => L + (i * (W - L - R)) / (DAYS - 1);
  const y = v => H - B - (v / max) * (H - T - B);

  let g = "";
  for (let k = 0; k <= 4; k++) {
    const v = (max / 4) * k;
    g += `<line class="grid-line" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>`;
    g += `<text x="${L - 10}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }
  g += `<line class="axis" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>`;

  // The last day is today, so the labels follow the real date.
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (DAYS - 1));
  const dayLabel = i => {
    const d = new Date(start); d.setDate(start.getDate() + i);
    return `${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}`;
  };
  for (let i = 0; i < DAYS; i++) {
    if (i % 2 === 0 || i === DAYS - 1) {
      g += `<text x="${x(i)}" y="${H - 12}" text-anchor="middle">${dayLabel(i)}</text>`;
    }
  }

  picked.forEach(a => {
    const pts = a.history.map((v, i) => [x(i), y(v)]);
    const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    g += `<path class="line" d="${d}" stroke="${a.color}"${a.type === "ai" ? ' stroke-dasharray="6 4"' : ""}/>`;
    pts.forEach((p, i) => {
      g += `<circle class="pt" cx="${p[0]}" cy="${p[1]}" r="4" fill="${a.color}"><title>${esc(a.name)}, ${dayLabel(i)}: ${a.history[i]} contacts</title></circle>`;
    });
    const last = pts[pts.length - 1];
    g += `<text class="end-label" x="${last[0] + 10}" y="${last[1] + 4}" style="fill:${a.color}">${esc(a.name)}</text>`;
  });

  if (!picked.length) g += `<text x="${W / 2}" y="${H / 2}" text-anchor="middle">Choose at least one agent above.</text>`;
  setSvg(svg, g);
}

/* ---------- Donut ---------- */
function renderDonut() {
  const cx = 100, cy = 100, r = 74, sw = 22;
  const C = 2 * Math.PI * r;
  const list = [...AGENTS].sort((a, b) => b.total - a.total);
  const total = list.reduce((s, a) => s + a.total, 0) || 1; // avoid dividing by zero when there are no contacts
  let offset = 0, arcs = "";
  list.forEach(a => {
    const frac = a.total / total;
    const len = frac * C;
    arcs += `<circle class="seg-arc" cx="${cx}" cy="${cy}" r="${r}" stroke="${a.color}" stroke-width="${sw}"
      stroke-dasharray="${Math.max(0, len - 1.5)} ${C}" stroke-dashoffset="${-offset}"
      transform="rotate(-90 ${cx} ${cy})"><title>${esc(a.name)}: ${a.total} contacts (${Math.round(frac * 100)}%)</title></circle>`;
    offset += len;
  });
  setSvg(document.getElementById("donut"), arcs +
    `<text class="center-num" x="${cx}" y="${cy + 4}" text-anchor="middle">${total}</text>
     <text class="center-lbl" x="${cx}" y="${cy + 24}" text-anchor="middle">contacts</text>`);
  document.getElementById("legend").innerHTML = list.map(a => `
    <li><i style="background:${a.color}"></i><span>${esc(a.name)}</span><b>${Math.round((a.total / total) * 100)}%</b></li>`).join("");
}

/* ---------- Performance ---------- */
function renderPerf() {
  const list = [...AGENTS].sort((a, b) => b.qa - a.qa);
  document.getElementById("qa").innerHTML = list.map(a => `
    <li>
      <span class="rank-name">${esc(a.name)}<small>${a.type === "ai" ? "AI agent" : "Human agent"} · ${esc(a.skill)}</small></span>
      <div class="rank-bar" role="progressbar" aria-label="${esc(a.name)} QA score" aria-valuenow="${a.qa}" aria-valuemin="0" aria-valuemax="100">
        <i data-w="${a.qa}" style="background:${a.color}"></i>
      </div>
      <span class="rank-val">${a.qa}<small>FCR ${a.fcr}% · AHT ${a.aht} min</small></span>
    </li>`).join("");

  const c = counts();
  const glance = ORDER.map(s => [LABEL[s], c[s], COLOR[s]]);
  document.getElementById("glance").innerHTML = glance.map(([l, n, col]) => `
    <li>
      <span class="rank-name"><span class="dot" style="background:${col}"></span>${l}</span>
      <div class="rank-bar"><i data-w="${(n / c.all) * 100}" style="background:${col}"></i></div>
      <span class="rank-val">${n}</span>
    </li>`).join("");
  animateBars("#view-perf .rank-bar i");
}

/* ---------- Agents view ---------- */
function matches(a, q, status, type) {
  if (status !== "all" && a.status !== status) return false;
  if (type !== "all" && a.type !== type) return false;
  if (!q) return true;
  return [a.name, a.skill, a.channels.join(" "), a.type === "ai" ? "AI" : "human"].join(" ").toLowerCase().includes(q);
}

function renderRoster() {
  const q = search.value.trim().toLowerCase();
  const list = AGENTS
    .filter(a => matches(a, q, statusSelect.value, typeSelect.value))
    .sort((x, y) => ORDER.indexOf(x.status) - ORDER.indexOf(y.status));

  none.hidden = list.length > 0;
  roster.innerHTML = list.map(a => `
    <article class="agent">
      <div class="who">
        <h2>${esc(a.name)}<span class="tag ${a.type}">${a.type === "ai" ? "AI" : "Human"}</span></h2>
        <div class="code">${esc(a.id)}</div>
      </div>
      <div class="status" data-s="${a.status}">
        <span class="dot" style="background:currentColor"></span>
        <span>${LABEL[a.status]}<small>${a.status === "handling" ? a.today + " contacts so far" : a.status === "available" ? "Ready for contacts" : a.status === "paused" ? "On break" : "Signed out"}</small></span>
      </div>
      <div class="meta"><b>${esc(a.skill)}</b><br>${a.channels.map(esc).join(", ")}</div>
      <div class="today">
        <div>${a.today} <span>contacts today</span></div>
        <div>QA ${a.qa} · FCR ${a.fcr}%</div>
        <div>AHT ${a.aht} min${a.type === "ai" ? ` · containment ${a.containment}%` : ""}</div>
        ${a.type === "ai"
          ? `<div>24/7 capacity · occupancy ${a.occupancy}%</div>`
          : `<div>Shift ${fmtHour(a.shift[0])}–${fmtHour(a.shift[1])} · ${a.contracted} h/week</div>
             <div>Adherence ${a.adherence}% · occupancy ${a.occupancy}% · shrinkage ${a.shrinkage}%</div>`}
      </div>
    </article>`).join("");
}

/* ---------- Events ---------- */
document.getElementById("chips").addEventListener("click", e => {
  const btn = e.target.closest(".chip");
  if (!btn) return;
  const id = btn.dataset.id;
  chartPick.has(id) ? chartPick.delete(id) : chartPick.add(id);
  btn.setAttribute("aria-pressed", String(chartPick.has(id)));
  renderLine();
});

document.querySelectorAll("[data-view]").forEach(btn => {
  btn.addEventListener("click", () => {
    const v = btn.dataset.view;
    document.querySelectorAll("[data-view]").forEach(b => b.setAttribute("aria-pressed", String(b === btn)));
    ["live", "perf", "roster", "wfm"].forEach(name => {
      document.getElementById("view-" + name).hidden = v !== name;
    });
    document.getElementById("rosterTools").hidden = v !== "roster";
    if (v === "perf") renderPerf();
    if (v === "roster") renderRoster();
    if (v === "wfm") renderWfm();
  });
});

statusSelect.addEventListener("change", renderRoster);
typeSelect.addEventListener("change", renderRoster);
search.addEventListener("input", renderRoster);

/* ---------- Start ---------- */
renderMenu();
renderKpis();
renderEscalations();
renderChannels();
renderQueues();
renderChips();
renderLine();
renderDonut();
renderPerf();
renderRoster();