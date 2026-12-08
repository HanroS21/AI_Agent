// Rendering and interaction. Data comes from data.js.

const LABEL = { handling: "Handling", available: "Available", paused: "Paused", offline: "Offline" };
const COLOR = { handling: "#6AA10A", available: "#F15519", paused: "#B8860B", offline: "#8A8F7A" };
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

/* ---------- Time zones ---------- */
// Minutes a time zone is ahead of UTC right now. This follows daylight saving, so it is right all year.
function tzOffsetMin(tz, date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(date).filter(p => p.type !== "literal").map(p => [p.type, Number(p.value)])
  );
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

// A short name for a zone: SAST for Johannesburg, otherwise GMT plus the offset, for example GMT+3.
function tzLabel(tz) {
  if (tz === "Africa/Johannesburg") return "SAST";
  const m = tzOffsetMin(tz);
  if (m === 0) return "GMT";
  const a = Math.abs(m);
  return `GMT${m > 0 ? "+" : "-"}${Math.floor(a / 60)}${a % 60 ? ":" + String(a % 60).padStart(2, "0") : ""}`;
}

// The time now in a zone, as HH:MM.
const timeIn = tz => new Date().toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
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
        <span><strong>${esc(clientName(e.client))}</strong> · ${esc(e.channel)} · ${esc(e.skill)}</span>
        <span class="wait">${mmss(e.waitSec)}</span>
        <small>${esc(e.id)} · From ${esc(e.from)}: ${esc(e.reason)}</small>
      </li>`).join("")
    : `<li class="esc-none"><span class="esc-empty">No escalations are waiting.</span></li>`;
}

/* ---------- Channels ---------- */
function renderChannels() {
  const max = Math.max(...CHANNELS.map(c => c.n));
  const total = CHANNELS.reduce((s, c) => s + c.n, 0);
  const cols = ["#F15519", "#6AA10A", "#C2500A", "#8CC63F"];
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
    const client = CLIENTS.find(c => c.id === q.client);
    const staffed = AGENTS.filter(a => a.clients.includes(q.client) && (a.status === "handling" || a.status === "available")).length;
    const slColor = q.sl >= client.slTarget ? "var(--lime)" : q.sl >= client.slTarget - 5 ? "var(--amber)" : "var(--red)";
    return `<li>
      <span><strong>${esc(client.name)}</strong><br><small class="muted">Target ${client.slTarget}%</small></span>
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
  // Show the seven busiest agents and group the rest, so the donut and legend stay readable.
  const sorted = [...AGENTS].sort((a, b) => b.total - a.total);
  const rest = sorted.slice(7);
  const list = rest.length
    ? [...sorted.slice(0, 7), { name: "Other agents", total: rest.reduce((s, a) => s + a.total, 0), color: "#8A8F7A" }]
    : sorted;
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
  return [a.name, a.skill, a.channels.join(" "), a.clients.map(clientName).join(" "), a.type === "ai" ? "AI" : "human"].join(" ").toLowerCase().includes(q);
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
      <div class="meta"><b>${esc(a.skill)}</b><br>${a.channels.map(esc).join(", ")}<br>${a.clients.map(id => esc(clientName(id))).join(", ")}</div>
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

/* ---------- Views ---------- */
// What to draw when each view is opened. The functions in wfm.js and management.js
// load after this file, so they are looked up when a tab is clicked, not now.
const VIEW_RENDERERS = {
  overview: () => renderOverview(),
  clients: () => renderClients(),
  exodus: () => renderExodus(),
  people: () => renderPeople(),
  systems: () => renderSystems(),
  aheeva: () => renderAheeva(),
  live: () => {},
  perf: () => { renderPerf(); renderQuality(); },
  wfm: () => renderWfm(),
  roster: () => renderRoster(),
  bulltech: () => renderBullTech(),
  btproducts: () => renderBtProducts()
};

/* ---------- Left menu ---------- */
// The menu is built from this list. Each group is one of the three businesses.
// To move a page to another group, move its line.
const NAV = [
  { company: "exahtech", items: [
    { view: "overview", label: "Overview",        icon: "grid" },
    { view: "clients",  label: "Clients",         icon: "building" },
    { view: "exodus",   label: "Exodus AI",       icon: "spark" },
    { view: "people",   label: "People",          icon: "users" },
    { view: "systems",  label: "Platform health", icon: "pulse" }
  ] },
  { company: "aheeva", items: [
    { view: "aheeva", label: "Aheeva overview",       icon: "grid" },
    { view: "live",   label: "Live supervisor",       icon: "radio" },
    { view: "perf",   label: "Quality and AI agents", icon: "check" },
    { view: "wfm",    label: "Intervals",             icon: "clock" },
    { view: "roster", label: "Agents",                icon: "headset" }
  ] },
  { company: "bulltech", items: [
    { view: "bulltech",   label: "BullTech overview",    icon: "grid" },
    { view: "btproducts", label: "Product deep dives",   icon: "layers" }
  ] }
];

const NAV_ICONS = {
  grid:     '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  building: '<path d="M4 21V5l8-2v18M12 9h8v12M7 9h2M7 13h2M7 17h2M15 13h2M15 17h2"/>',
  spark:    '<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/>',
  users:    '<path d="M16 19v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 19v-1a4 4 0 0 0-3-3.8M16 4.2a3.5 3.5 0 0 1 0 6.6"/>',
  pulse:    '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  radio:    '<path d="M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9 9 0 0 0 0 13M18.5 5.5a9 9 0 0 1 0 13"/>',
  check:    '<path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6"/>',
  clock:    '<path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2"/>',
  headset:  '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><path d="M4 14h3v5H5a1 1 0 0 1-1-1zM20 14h-3v5h2a1 1 0 0 0 1-1z"/>',
  layers:   '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>'
};

// The logo files for the three businesses. The name stays in the alt text for screen readers.
const LOGO_FILES = { exahtech: "exahtech.png", aheeva: "aheeva.png", bulltech: "bulltech.png", exodus: "exodus.png" };
const coLogo = (company, size = "sm") =>
  `<img class="co-logo ${size}" data-co="${company}" src="${LOGO_FILES[company]}" alt="${company === "exodus" ? "Exodus AI" : esc(COMPANIES[company].name)}">`;

const NAV_LOOKUP = {};
NAV.forEach(g => g.items.forEach(i => { NAV_LOOKUP[i.view] = { ...i, company: g.company }; }));

function buildNav() {
  document.getElementById("sbNav").innerHTML = NAV.map(g => `
    <div class="sb-section" data-company="${g.company}">
      <p class="sb-title"><span class="dot" data-company="${g.company}"></span><span class="sb-label">${coLogo(g.company, "sm")}</span></p>
      <ul>${g.items.map(i => `
        <li><button type="button" class="sb-item" data-view="${i.view}" title="${esc(i.label)}">
          <span class="sb-ico"><svg viewBox="0 0 24 24" aria-hidden="true">${NAV_ICONS[i.icon]}</svg></span>
          <span class="sb-text">${esc(i.label)}</span>
        </button></li>`).join("")}
      </ul>
    </div>`).join("");
}

const appEl = document.getElementById("app");
const narrow = window.matchMedia("(max-width: 900px)");

// Desktop: the menu shrinks to a strip of icons. Phone: it slides over the page.
function setCollapsed(collapsed, remember = true) {
  appEl.classList.toggle("collapsed", collapsed);
  const btn = document.getElementById("sbToggle");
  btn.setAttribute("aria-expanded", String(!collapsed));
  btn.setAttribute("aria-label", collapsed ? "Open menu" : "Close menu");
  btn.title = collapsed ? "Open menu" : "Close menu";
  if (remember) { try { localStorage.setItem("exahtech-menu", collapsed ? "closed" : "open"); } catch (e) { /* storage can be blocked */ } }
}
// On a phone the menu is a drawer. Opening it moves focus into the menu, and closing it can hand focus back to the button.
function openDrawer() {
  appEl.classList.add("drawer-open");
  document.getElementById("sbOpen").setAttribute("aria-expanded", "true");
  const current = document.querySelector(".sb-item[aria-current]") || document.querySelector(".sb-item");
  if (current) current.focus();
}
function closeDrawer(returnFocus) {
  if (!appEl.classList.contains("drawer-open")) return;
  appEl.classList.remove("drawer-open");
  const opener = document.getElementById("sbOpen");
  opener.setAttribute("aria-expanded", "false");
  if (returnFocus) opener.focus();
}

function showView(v, opts = {}) {
  if (!VIEW_RENDERERS[v]) v = "overview";
  const item = NAV_LOOKUP[v];
  Object.keys(VIEW_RENDERERS).forEach(name => { document.getElementById("view-" + name).hidden = name !== v; });
  document.querySelectorAll(".sb-item").forEach(b => {
    if (b.dataset.view === v) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  document.getElementById("rosterTools").hidden = v !== "roster";
  document.getElementById("pageTitle").textContent = item.label;
  document.getElementById("pageCrumb").innerHTML = coLogo(item.company, "sm");
  appEl.dataset.company = item.company;
  document.title = item.company === "exahtech" ? `${item.label} · ExAhTech` : `${item.label} · ${COMPANIES[item.company].name} · ExAhTech`;
  VIEW_RENDERERS[v]();
  closeDrawer();
  try { history.replaceState(null, "", "#" + v); } catch (e) { /* not available on some file previews */ }
  if (opts.scroll !== false) window.scrollTo(0, 0);
  // Move focus to the page title so keyboard and screen reader users land at the top of the new page.
  if (opts.focus !== false) document.getElementById("pageTitle").focus({ preventScroll: true });
}

buildNav();
window.addEventListener("hashchange", () => {
  const v = location.hash.slice(1);
  if (NAV_LOOKUP[v] && document.getElementById("pageTitle").textContent !== NAV_LOOKUP[v].label) showView(v);
});
document.getElementById("sbNav").addEventListener("click", e => {
  const btn = e.target.closest("[data-view]");
  if (btn) showView(btn.dataset.view);
});
document.addEventListener("click", e => {
  const go = e.target.closest("[data-go]");
  if (go) showView(go.dataset.go);
});
document.getElementById("sbToggle").addEventListener("click", () => (narrow.matches ? closeDrawer(true) : setCollapsed(!appEl.classList.contains("collapsed"))));
document.getElementById("sbOpen").addEventListener("click", openDrawer);
document.getElementById("sbScrim").addEventListener("click", () => closeDrawer(true));
document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(true); });
// Start collapsed if you closed it last time. With no saved choice, a mid-size screen starts collapsed to leave room for tables.
try {
  const saved = localStorage.getItem("exahtech-menu");
  if (saved === "closed") setCollapsed(true);
  else if (saved === null && !narrow.matches && window.innerWidth < 1180) setCollapsed(true, false);
} catch (e) { /* storage can be blocked */ }

const tickClock = () => { document.getElementById("sbClock").textContent = `${timeIn(TIMEZONE)} SAST`; };
tickClock();
setInterval(tickClock, 30000);

/* ---------- Events ---------- */
document.getElementById("chips").addEventListener("click", e => {
  const btn = e.target.closest(".chip");
  if (!btn) return;
  const id = btn.dataset.id;
  chartPick.has(id) ? chartPick.delete(id) : chartPick.add(id);
  btn.setAttribute("aria-pressed", String(chartPick.has(id)));
  renderLine();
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