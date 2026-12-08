// Management views for ExAhTech: overview, clients, quality and AI, people, systems.
// Reads the sample data in data.js. Loaded after app.js and wfm.js, which supply esc(), avg(), animateBars() and INTERVALS.

/* ---------- Helpers ---------- */
const fmtPct = (n, d = 0) => `${n.toFixed(d)}%`;
// Dates and hours use non-breaking spaces so a table cell never splits "28 Feb 2027" across two lines.
const nb = s => s.replace(/ /g, " ");
const fmtDate = s => nb(new Date(s + "T00:00:00").toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" }));
const daysTo = s => { const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((new Date(s + "T00:00:00") - t) / 864e5); };
const pill = (cls, text) => `<span class="pill ${cls}">${esc(text)}</span>`;
const byId = id => document.getElementById(id);
const COL = { lime: "var(--lime)", orange: "var(--orange)", amber: "var(--amber)", red: "var(--red)", grey: "var(--grey)" };

const mkKpi = (label, v, unit = "", note = "", alert = false) =>
  `<div class="kpi ${alert ? "alert" : ""}"><span>${label}</span><b>${v}<small>${unit}</small></b>${note ? `<em>${note}</em>` : ""}</div>`;

const table = (heads, rows, extra = "") =>
  `<div class="tbl-wrap" tabindex="0"><table class="gap-table ${extra}"><thead><tr>${heads.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead>` +
  `<tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

// One row of a ranked bar list. val and valSub are trusted markup built in this file.
const rankRow = (name, sub, w, color, val, valSub = "") => `<li>
  <span class="rank-name">${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ""}</span>
  <div class="rank-bar" role="progressbar" aria-label="${esc(name)}" aria-valuenow="${Math.round(w)}" aria-valuemin="0" aria-valuemax="100"><i data-w="${Math.min(100, Math.max(0, w))}" style="background:${color}"></i></div>
  <span class="rank-val">${val}${valSub ? `<small>${valSub}</small>` : ""}</span>
</li>`;

function totals() {
  const sum = f => CLIENTS.reduce((s, c) => s + f(c), 0);
  const contacts = sum(c => c.contacts);
  const ai = sum(c => c.aiContacts);
  return {
    contacts, ai, human: contacts - ai,
    csat: sum(c => c.csat * c.contacts) / contacts,
    containment: (ai / contacts) * 100,
    abandon: sum(c => c.abandon * c.contacts) / contacts
  };
}

/* ---------- Alerts: everything that needs a manager's attention ---------- */
function buildAlerts() {
  const out = [];
  const add = (sev, area, who, text) => out.push({ sev, area, who, text });

  CLIENTS.forEach(c => {
    const gap = c.slTarget - c.sl;
    if (gap > 0) add(gap > 5 ? "bad" : "warn", "Service level", c.name,
      `${c.sl}% this month against a ${c.slTarget}% target, with ${c.breaches} breach${c.breaches === 1 ? "" : "es"} so far.`);
    if (c.abandon > 5) add("warn", "Abandoned contacts", c.name, `${c.abandon}% of contacts were abandoned this month.`);
    const d = daysTo(c.renewal);
    if (d >= 0 && d <= 60) add("warn", "Contract renewal", c.name,
      `Contract ends ${fmtDate(c.renewal)}, in ${d} days. ${gap > 0 ? "Service level is below target, so expect questions." : "Start the renewal talk now."}`);
  });

  SERVICE_LINES.filter(l => l.id !== "engage").forEach(l => CLIENTS.forEach(c => {
    const s = lineStatus(c, l.id);
    if (s.used && s.cls !== "ok") add(s.cls, l.name, c.name, lineAlertText(l.id, s));
  }));

  CLIENTS.forEach(c => {
    const days = supportDays(c);
    const d = DEPLOYMENTS[c.id];
    if (days <= 60) add(days < 0 ? "bad" : "warn", "Support contract", c.name,
      `${d.support} support ${days < 0 ? "ended" : "ends"} on ${fmtDate(d.supportEnds)}${days >= 0 ? `, in ${days} days` : ""}.`);
    const up = upgradeStatus(c.id);
    if (up.risk) add("warn", "Aheeva 10 upgrade", c.name, `${up.progress}% done. ${up.note}.`);
  });
  CLIENTS.forEach(c => {
    const l = LOCATIONS[c.id];
    const cv = coverage(l);
    if (cv.cls === "ok") return;
    add(cv.cls, "Coverage", c.name,
      `Open ${fmtH(l.hours[0])} to ${fmtH(l.hours[1])} in ${l.city}, which is ${fmtH(cv.s)} to ${fmtH(cv.e)} SAST. ` +
      (cv.overlap === 0 ? "Johannesburg shifts cover none of it." : `${+cv.gap.toFixed(1)} hours a day fall outside Johannesburg shifts (${fmtH(HOME_HOURS[0])} to ${fmtH(HOME_HOURS[1])}).`));
  });
  DIALIQ.filter(d => d.abandon > 3).forEach(d =>
    add("bad", "Dial IQ", clientName(d.client), `${d.name} is abandoning ${d.abandon}% of answered calls. Keep it under 3%.`));
  CLI_POOLS.forEach(p => {
    const share = (p.flagged / p.numbers) * 100;
    if (share > 10) add("warn", "CLI Manager", clientName(p.client), `${p.flagged} of ${p.numbers} numbers are flagged as spam-likely (${share.toFixed(0)}%).`);
  });
  Object.entries(AUTHENTICALL).forEach(([id, a]) => {
    if (a.success < 97) add("warn", "AuthentiCall", clientName(id), `Only ${a.success}% of verifications succeed, and each takes ${a.ms} ms.`);
  });
  Object.entries(TEAMSCALLER).forEach(([id, t]) => {
    if (t.failed > 2) add("warn", "TeamsCaller", clientName(id), `${t.failed}% of Teams calls failed today.`);
  });
  EXODUS_MODELS.filter(modelDue).forEach(m =>
    add("warn", "Exodus AI", m.name, `${m.change < 0 ? `Score is down ${-m.change} points. ` : ""}Last retrained ${-daysTo(m.retrained)} days ago.`));

  SYSTEMS.filter(s => s.status !== "ok").forEach(s =>
    add(s.status === "down" ? "bad" : "warn", "Systems", s.name, `${s.status === "down" ? "Down" : "Degraded"}. ${s.note || "Check the Services tab."}`));

  ESCALATIONS.filter(e => e.waitSec > 180).forEach(e =>
    add("bad", "Escalation", clientName(e.client), `${e.id} has waited ${Math.floor(e.waitSec / 60)} min ${e.waitSec % 60} s for a person. ${e.reason}.`));

  const short = INTERVALS.filter(i => i.actual !== null && i.loggedIn !== null && i.loggedIn < i.required).length;
  if (short > 0) add("warn", "Staffing", "Today", `${short} past interval${short === 1 ? " was" : "s were"} short-staffed. See the Intervals tab.`);

  if (PEOPLE.attrition > PEOPLE.attritionTarget) add("warn", "People", "Attrition", `${PEOPLE.attrition}% annualised against a ${PEOPLE.attritionTarget}% target.`);
  if (PEOPLE.absenteeism > PEOPLE.absenteeismTarget) add("warn", "People", "Absenteeism", `${PEOPLE.absenteeism}% against a ${PEOPLE.absenteeismTarget}% target.`);

  const flagged = Object.values(AI_STATS).reduce((s, a) => s + a.flagged, 0);
  if (flagged > 10) add("warn", "AI quality", "AI agents", `${flagged} AI answers were flagged today and are waiting for review.`);

  return out.sort((a, b) => (a.sev === b.sev ? 0 : a.sev === "bad" ? -1 : 1));
}

/* ---------- Service lines ---------- */
// Simple outline icons, drawn in the page's text colour.
const ICONS = {
  engage:      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11h-9l-4 3.5V16H4z"/></svg>',
  communicate: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><path d="M4 14h3v5H5a1 1 0 0 1-1-1zM20 14h-3v5h2a1 1 0 0 0 1-1z"/></svg>',
  optimize:    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20v-8M12 20V4M19 20v-5"/></svg>',
  connect:     '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.5"/><circle cx="19" cy="5" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M7.3 11l9.4-4.8M7.3 13l9.4 4.8"/></svg>'
};

const STATUS_TEXT = { ok: "Healthy", warn: "At risk", bad: "Action needed" };
const STATUS_COLOR = { ok: COL.lime, warn: COL.amber, bad: COL.red };
const RANK = { ok: 0, warn: 1, bad: 2 };
const worst = list => list.reduce((w, c) => (RANK[c] > RANK[w] ? c : w), "ok");
const mkStatus = (cls, extra) => ({ used: true, cls, text: STATUS_TEXT[cls], color: STATUS_COLOR[cls], ...extra });

// How one client is doing on one service line. Returns { used: false } if they do not buy it.
function lineStatus(c, id) {
  if (id === "engage") {
    const gap = c.sl - c.slTarget;
    return mkStatus(gap >= 0 ? "ok" : gap >= -5 ? "warn" : "bad", { value: `${c.sl}%`, detail: `target ${c.slTarget}%` });
  }
  const u = (SERVICE_USAGE[c.id] || {})[id];
  if (!u) return { used: false };
  if (id === "communicate") {
    return mkStatus(u.mos >= 4 ? "ok" : u.mos >= 3.6 ? "warn" : "bad", { value: `${u.seats} seats`, detail: `quality ${u.mos.toFixed(1)}`, u });
  }
  if (id === "optimize") {
    return mkStatus(u.recorded >= 98 ? "ok" : u.recorded >= 95 ? "warn" : "bad", { value: `${u.recorded}%`, detail: "calls recorded", u });
  }
  const util = (u.peak / u.channels) * 100;
  return mkStatus(util > 90 ? "bad" : util >= 80 || u.asr < 55 ? "warn" : "ok", { value: `${util.toFixed(0)}%`, detail: "channels at peak", util, u });
}

const clientStatus = c => lineStatus(c, "engage");

// The worst result across every service line the client uses.
function clientOverall(c) {
  const cls = worst(SERVICE_LINES.map(l => lineStatus(c, l.id)).filter(s => s.used).map(s => s.cls));
  return { cls, text: STATUS_TEXT[cls], color: STATUS_COLOR[cls] };
}

function lineAlertText(id, s) {
  if (id === "communicate") return `Call quality is ${s.u.mos.toFixed(1)} of 5. Healthy is 4.0 or more.`;
  if (id === "optimize") return `Only ${s.u.recorded}% of calls are recorded. Aim for 98% or more.`;
  return `${s.u.peak} of ${s.u.channels} channels were in use at peak (${s.util.toFixed(0)}%).${s.u.asr < 55 ? " The answer rate is low." : " Plan more capacity."}`;
}

// Totals for one service line across the clients that use it, plus the health of its products.
function lineSummary(id) {
  const users = CLIENTS.filter(c => lineStatus(c, id).used);
  const sts = users.map(c => lineStatus(c, id));
  const comps = SYSTEMS.filter(s => s.line === id);
  const sum = f => users.reduce((t, c) => t + f(c), 0);
  const compCls = comps.some(s => s.status === "down") ? "bad" : comps.some(s => s.status !== "ok") ? "warn" : "ok";
  const cls = worst([compCls, ...sts.map(s => s.cls)]);
  const out = { cls, healthy: comps.filter(s => s.status === "ok").length, total: comps.length };
  const n = x => x.toLocaleString("en-ZA");
  const u = c => SERVICE_USAGE[c.id][id];

  if (id === "engage") {
    const contacts = sum(c => c.contacts);
    const ai = sum(c => c.aiContacts);
    return { ...out, big: n(contacts), bigLabel: "contacts this month",
      stats: [["Clients", users.length], ["Resolved by AI", fmtPct((ai / contacts) * 100)], ["Meeting target", `${users.filter(c => c.sl >= c.slTarget).length} of ${users.length}`]] };
  }
  if (id === "communicate") {
    return { ...out, big: n(sum(c => u(c).seats)), bigLabel: "active seats",
      stats: [["Clients", users.length], ["Voice minutes", `${Math.round(sum(c => u(c).minutes) / 1000)}k`], ["Call quality", (sum(c => u(c).mos) / users.length).toFixed(1)]] };
  }
  if (id === "optimize") {
    return { ...out, big: n(sum(c => u(c).verified)), bigLabel: "calls verified",
      stats: [["Clients", users.length], ["Spoofs stopped", n(sum(c => u(c).blocked))], ["Recorded", fmtPct(sum(c => u(c).recorded) / users.length, 1)]] };
  }
  const peak = sum(c => u(c).peak);
  const cap = sum(c => u(c).channels);
  return { ...out, big: fmtPct((peak / cap) * 100), bigLabel: "of channels used at peak",
    stats: [["Clients", users.length], ["Numbers", n(sum(c => u(c).numbers))], ["Open ports", sum(c => u(c).ports)]] };
}

const matrixCell = (c, id) => {
  const s = lineStatus(c, id);
  return s.used ? `${pill(s.cls, s.text)}<div class="muted cell-sub">${esc(s.value)} · ${esc(s.detail)}</div>` : `<span class="muted">Not used</span>`;
};

/* ---------- Needs attention list ---------- */
// Which page to open for each kind of alert.
const ALERT_GO = {
  "Service level": "clients", "Abandoned contacts": "clients", "Contract renewal": "clients", "Support contract": "clients", "Coverage": "clients",
  "Aheeva 10 upgrade": "aheeva", "Dial IQ": "aheeva", "Engage": "aheeva", "Optimize": "aheeva",
  "Communicate": "bulltech", "Connect": "bulltech", "CLI Manager": "btproducts", "AuthentiCall": "btproducts", "TeamsCaller": "btproducts",
  "Exodus AI": "exodus", "Systems": "systems", "Escalation": "live", "Staffing": "wfm", "People": "people", "AI quality": "perf"
};
let alertsExpanded = false;

function renderAlertList(alerts) {
  const shown = alertsExpanded ? alerts : alerts.slice(0, 8);
  byId("ovAlerts").innerHTML = shown.length
    ? shown.map(a => {
        const go = ALERT_GO[a.area];
        return `<li class="${a.sev === "bad" ? "long" : ""}">
          <span><strong>${esc(a.area)}</strong> · ${esc(a.who)}</span>
          <span class="wait txt">${a.sev === "bad" ? "Act now" : "Watch"}</span>
          <small>${esc(a.text)}</small>
          ${go ? `<button type="button" class="link-go" data-go="${go}">Open ${esc(NAV_LOOKUP[go].label)}</button>` : ""}
        </li>`;
      }).join("") + (alerts.length > 8
        ? `<li class="esc-none"><button type="button" class="link-go" id="alertsMore" aria-expanded="${alertsExpanded}">${alertsExpanded ? "Show fewer" : `Show all ${alerts.length}`}</button></li>`
        : "")
    : `<li class="esc-none"><span class="esc-empty">Nothing needs attention right now.</span></li>`;
}

document.addEventListener("click", e => {
  if (!e.target.closest("#alertsMore")) return;
  alertsExpanded = !alertsExpanded;
  renderAlertList(buildAlerts());
  byId("alertsMore").focus();
});

/* ---------- Overview ---------- */
function renderOverview() {
  renderRegionTiles();
  byId("ovCompanies").innerHTML = companyCards();
  const t = totals();
  const alerts = buildAlerts();
  const urgent = alerts.filter(a => a.sev === "bad").length;
  const meeting = CLIENTS.filter(c => c.sl >= c.slTarget).length;
  const hour = Number(timeIn(TIMEZONE).slice(0, 2)); // Johannesburg time, not the viewer's clock
  const part = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";

  byId("ovHero").innerHTML = `
    <div class="hero-box">
      <p class="hero-eyebrow">Operations overview · Johannesburg</p>
      <h2>Good ${part}. ${urgent ? `${urgent} urgent item${urgent === 1 ? " needs" : "s need"} action` : "Nothing urgent right now"}.</h2>
      <p class="hero-sub">${alerts.length - urgent} more to keep an eye on across ${SERVICE_LINES.length} service lines and ${CLIENTS.length} clients.</p>
    </div>
    <ul class="hero-chips">
      <li><b>${CLIENTS.length}</b><span>clients</span></li>
      <li><b>${AGENTS.length}</b><span>agents, ${AGENTS.filter(a => a.type === "ai").length} AI</span></li>
      <li><b>${t.contacts.toLocaleString("en-ZA")}</b><span>contacts this month</span></li>
    </ul>`;

  byId("ovKpis").innerHTML =
    mkKpi("Clients meeting target", meeting, `of ${CLIENTS.length}`, "Service level against contract", meeting < CLIENTS.length) +
    mkKpi("Live on Aheeva 10", CLIENTS.filter(c => UPGRADES[c.id].state === "live").length, `of ${CLIENTS.length}`, "Clients on the current platform") +
    mkKpi("Abandoned contacts", t.abandon.toFixed(1), "%", "Customers who gave up waiting", t.abandon > 5) +
    mkKpi("Customer satisfaction", t.csat.toFixed(1), "/ 5", "Weighted by contacts") +
    mkKpi("AI containment", t.containment.toFixed(0), "%", "Resolved with no person") +
    mkKpi("Needs attention", alerts.length, "", `${urgent} urgent`, urgent > 0);

  byId("ovLines").innerHTML = SERVICE_LINES.map(l => {
    const s = lineSummary(l.id);
    return `<article class="line-card" data-line="${l.id}">
      <header><span class="ico">${ICONS[l.id]}</span><div><h3>${esc(l.name)}</h3><p>${esc(l.about)}</p></div></header>
      <div class="lc-big"><b>${s.big}</b><span>${s.bigLabel}</span></div>
      <dl class="lc-stats">${s.stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
      <footer>${pill(s.cls, STATUS_TEXT[s.cls])}<span>${s.healthy} of ${s.total} products healthy</span></footer>
    </article>`;
  }).join("");

  renderAlertList(alerts);

  byId("ovWork").innerHTML =
    rankRow("Resolved by AI agents", "No person needed", (t.ai / t.contacts) * 100, COL.orange, t.ai.toLocaleString("en-ZA"), `${fmtPct((t.ai / t.contacts) * 100)} of contacts`) +
    rankRow("Handled by people", "Including AI handovers", (t.human / t.contacts) * 100, COL.lime, t.human.toLocaleString("en-ZA"), `${fmtPct((t.human / t.contacts) * 100)} of contacts`);

  byId("ovMatrix").innerHTML = table(
    ["Client", ...SERVICE_LINES.map(l => esc(l.name)), "Renewal"],
    CLIENTS.map(c => [`<strong>${esc(c.name)}</strong><div class="muted cell-sub">${esc(c.sector)}</div>`,
      ...SERVICE_LINES.map(l => matrixCell(c, l.id)), fmtDate(c.renewal)]));

  animateBars("#view-overview .rank-bar i");
}

/* ---------- Clients ---------- */
function lineTable(id) {
  const rows = CLIENTS.map(c => ({ c, s: lineStatus(c, id) })).filter(r => r.s.used);
  const name = r => `<strong>${esc(r.c.name)}</strong>`;
  const n = x => x.toLocaleString("en-ZA");
  if (!rows.length) return `<p class="none">No clients use this service line yet.</p>`;
  if (id === "engage") {
    return table(["Client", "Contacts", "Service level", "Abandoned", "CSAT", "Resolved by AI", "Status"],
      rows.map(r => [name(r), n(r.c.contacts), `${r.c.sl}% <span class="muted">target ${r.c.slTarget}%</span>`, `${r.c.abandon}%`, r.c.csat.toFixed(1), `${r.c.containment}%`, pill(r.s.cls, r.s.text)]));
  }
  if (id === "communicate") {
    return table(["Client", "Seats", "Voice minutes", "Call quality", "Status"],
      rows.map(r => [name(r), n(r.s.u.seats), n(r.s.u.minutes), `${r.s.u.mos.toFixed(1)} of 5`, pill(r.s.cls, r.s.text)]));
  }
  if (id === "optimize") {
    return table(["Client", "Calls verified", "Spoofs stopped", "Calls recorded", "Status"],
      rows.map(r => [name(r), n(r.s.u.verified), n(r.s.u.blocked), `${r.s.u.recorded}%`, pill(r.s.cls, r.s.text)]));
  }
  return table(["Client", "Channels at peak", "Numbers", "Open ports", "Answer rate", "Status"],
    rows.map(r => [name(r), `${r.s.u.peak} of ${r.s.u.channels} <span class="muted">(${r.s.util.toFixed(0)}%)</span>`, n(r.s.u.numbers), r.s.u.ports ? pill("warn", String(r.s.u.ports)) : "0", `${r.s.u.asr}%`, pill(r.s.cls, r.s.text)]));
}

function renderClients() {
  renderRegions();
  renderDeployment();
  byId("clTable").innerHTML = table(
    ["Client", "Sector", "Services used", "Contacts", "Service level", "CSAT", "Renewal", "Overall"],
    CLIENTS.map(c => {
      const o = clientOverall(c);
      const used = SERVICE_LINES.filter(l => lineStatus(c, l.id).used);
      return [`<strong>${esc(c.name)}</strong>`, esc(c.sector),
        `<div class="mods slim">${used.map(l => `<span class="tag-line" data-line="${l.id}">${esc(l.name)}</span>`).join("")}</div>`,
        c.contacts.toLocaleString("en-ZA"), `${c.sl}% <span class="muted">target ${c.slTarget}%</span>`, c.csat.toFixed(1), fmtDate(c.renewal), pill(o.cls, o.text)];
    }));

  byId("clSla").innerHTML = CLIENTS.map(c => {
    const s = clientStatus(c);
    return rankRow(c.name, c.sector, c.sl, s.color, `${c.sl}%`, `target ${c.slTarget}% · ${c.breaches} breach${c.breaches === 1 ? "" : "es"}`);
  }).join("");

  byId("clRenewals").innerHTML = table(
    ["Client", "Ends", "Days left", "Overall"],
    [...CLIENTS].sort((a, b) => daysTo(a.renewal) - daysTo(b.renewal)).map(c => {
      const d = daysTo(c.renewal);
      const o = clientOverall(c);
      return [`<strong>${esc(c.name)}</strong>`, fmtDate(c.renewal), d <= 60 ? pill("warn", `${d} days`) : `${d} days`, pill(o.cls, o.text)];
    }));

  animateBars("#view-clients .rank-bar i");
}


/* ---------- Quality and AI ---------- */
function renderQuality() {
  const ai = AGENTS.filter(a => a.type === "ai");
  byId("qAi").innerHTML = table(
    ["AI agent", "Clients", "Resolved alone", "Handover rate", "Confidence", "Flagged today", "Answer time", "Uptime"],
    ai.map(a => {
      const s = AI_STATS[a.id];
      return [`<strong>${esc(a.name)}</strong>`, esc(a.clients.map(clientName).join(", ")), `${a.containment}%`,
        s.esc > 30 ? pill("warn", `${s.esc}%`) : `${s.esc}%`, s.conf < 80 ? pill("warn", `${s.conf}%`) : `${s.conf}%`,
        s.flagged >= 4 ? pill("warn", String(s.flagged)) : String(s.flagged), `${s.latency.toFixed(1)} s`,
        s.uptime < 99.7 ? pill("warn", `${s.uptime}%`) : `${s.uptime}%`];
    }));

  const maxR = Math.max(...ESC_REASONS.map(r => r.n));
  const totalR = ESC_REASONS.reduce((s, r) => s + r.n, 0);
  byId("qReasons").innerHTML = ESC_REASONS.map(r =>
    rankRow(r.reason, "", (r.n / maxR) * 100, COL.orange, String(r.n), `${fmtPct((r.n / totalR) * 100)} of handovers`)).join("");

  byId("qCsat").innerHTML = [...CLIENTS].sort((a, b) => b.csat - a.csat).map(c =>
    rankRow(c.name, c.sector, (c.csat / 5) * 100, c.csat >= 4.3 ? COL.lime : c.csat >= 4.1 ? COL.amber : COL.red, c.csat.toFixed(1), "out of 5")).join("");

  const flagged = Object.values(AI_STATS).reduce((s, a) => s + a.flagged, 0);
  byId("qComp").innerHTML =
    mkKpi("Consent captured", COMPLIANCE.consent, "%", "Target 100%", COMPLIANCE.consent < 99) +
    mkKpi("Recordings within retention", COMPLIANCE.retention, "%", "POPIA retention policy") +
    mkKpi("Card data removed", COMPLIANCE.cardRedaction, "%", "From transcripts", COMPLIANCE.cardRedaction < 99.5) +
    mkKpi("Data requests open", COMPLIANCE.dsarOpen, "", `${COMPLIANCE.dsarOverdue} overdue`, COMPLIANCE.dsarOverdue > 0) +
    mkKpi("QA reviews done", COMPLIANCE.qaDone, `of ${COMPLIANCE.qaTarget}`, `${fmtPct((COMPLIANCE.qaDone / COMPLIANCE.qaTarget) * 100)} of target`, COMPLIANCE.qaDone < COMPLIANCE.qaTarget * 0.8) +
    mkKpi("AI answers to review", flagged, "", "Flagged today", flagged > 10);

  animateBars("#view-perf .rank-bar i");
}

/* ---------- People ---------- */
function renderPeople() {
  const humans = AGENTS.filter(a => a.type === "human");
  const adh = avg(humans.map(a => a.adherence));
  byId("ppKpis").innerHTML =
    mkKpi("Human agents", humans.length, "", `${AGENTS.length - humans.length} AI agents alongside`) +
    mkKpi("Support staff", PEOPLE.supportStaff, "", "Supervisors, QA, trainers, tech") +
    mkKpi("Attrition", PEOPLE.attrition, "%", `Annualised. Target ${PEOPLE.attritionTarget}%`, PEOPLE.attrition > PEOPLE.attritionTarget) +
    mkKpi("Absenteeism", PEOPLE.absenteeism, "%", `Target ${PEOPLE.absenteeismTarget}%`, PEOPLE.absenteeism > PEOPLE.absenteeismTarget) +
    mkKpi("Schedule adherence", adh.toFixed(0), "%", "Human agents", adh < 90) +
    mkKpi("Overtime this month", PEOPLE.overtimeHours, "h", "Month to date") +
    mkKpi("Open vacancies", PEOPLE.vacancies, "", `${PEOPLE.inTraining} new hires in training`, PEOPLE.vacancies > 2) +
    mkKpi("Training complete", PEOPLE.trainingDone, "%", "Required courses", PEOPLE.trainingDone < 90);

  byId("ppAgents").innerHTML = table(
    ["Agent", "Skill", "Shift", "Hours per week", "Adherence", "Occupancy", "Shrinkage"],
    humans.map(a => [`<strong>${esc(a.name)}</strong>`, esc(a.skill), `${fmtHour(a.shift[0])} to ${fmtHour(a.shift[1])}`, `${a.contracted} h`,
      a.adherence < 90 ? pill("warn", `${a.adherence}%`) : `${a.adherence}%`, `${a.occupancy}%`,
      a.shrinkage > 20 ? pill("warn", `${a.shrinkage}%`) : `${a.shrinkage}%`]));

  byId("ppTraining").innerHTML = table(
    ["Agent", "Course", "Due", "Status"],
    [...TRAINING_DUE].sort((a, b) => daysTo(a.due) - daysTo(b.due)).map(t => {
      const d = daysTo(t.due);
      return [`<strong>${esc(t.who)}</strong>`, esc(t.item), fmtDate(t.due),
        d < 0 ? pill("bad", `${-d} days overdue`) : d <= 7 ? pill("warn", `Due in ${d} days`) : pill("ok", `Due in ${d} days`)];
    }));
}

/* ---------- Systems ---------- */
function renderSystems() {
  const ok = SYSTEMS.filter(s => s.status === "ok").length;
  const open = INCIDENTS.filter(i => i.status !== "Resolved");
  byId("syKpis").innerHTML =
    mkKpi("Systems healthy", ok, `of ${SYSTEMS.length}`, "Channels and integrations", ok < SYSTEMS.length) +
    mkKpi("Open incidents", open.length, "", `${open.filter(i => i.sev === "bad").length} serious`, open.some(i => i.sev === "bad")) +
    mkKpi("Average uptime", avg(SYSTEMS.map(s => s.uptime)).toFixed(2), "%", "Last 30 days") +
    mkKpi("AI answer time", avg(Object.values(AI_STATS).map(s => s.latency)).toFixed(1), "s", "Across AI agents");

  // One tile per ExAhTech service line, showing how many of its products are healthy.
  byId("syLines").innerHTML = SERVICE_LINES.map(l => {
    const items = SYSTEMS.filter(s => s.line === l.id);
    const healthy = items.filter(s => s.status === "ok").length;
    return mkKpi(esc(l.name), healthy, `of ${items.length} healthy`, esc(l.about), healthy < items.length);
  }).join("");

  const label = { ok: ["ok", "Healthy"], degraded: ["warn", "Degraded"], down: ["bad", "Down"] };
  byId("syTable").innerHTML = table(
    ["Product", "Business", "Service line", "Status", "Uptime (30 days)", "Response time", "Note"],
    SYSTEMS.map(s => [`<strong>${esc(s.name)}</strong>`, ownerTag(s.owner), esc(lineNameOf(s.line)), pill(...label[s.status]), `${s.uptime}%`, esc(s.latency), esc(s.note)]), "wrap-last");

  const list = [...INCIDENTS].sort((a, b) => (a.status === "Resolved") - (b.status === "Resolved"));
  byId("syIncidents").innerHTML = list.map(i => `<li class="${i.sev === "bad" && i.status !== "Resolved" ? "long" : ""}">
      <span><strong>${esc(i.id)}</strong> · ${esc(i.title)}</span>
      <span class="wait txt">${esc(i.status)}</span>
      <small>${esc(i.client)} · opened ${esc(i.opened)}</small>
    </li>`).join("");
}

/* ---------- Deployment and support ---------- */
const supportDays = c => daysTo(DEPLOYMENTS[c.id].supportEnds);

function renderDeployment() {
  byId("clDeploy").innerHTML = table(
    ["Client", "Hosting", "Support", "Support ends", "Connects with", "Modules deployed"],
    CLIENTS.map(c => {
      const d = DEPLOYMENTS[c.id];
      const days = supportDays(c);
      const ends = days < 0 ? pill("bad", `Ended ${fmtDate(d.supportEnds)}`) : days <= 60 ? pill("warn", `${fmtDate(d.supportEnds)} · ${days} days`) : fmtDate(d.supportEnds);
      return [`<strong>${esc(c.name)}</strong>`, esc(d.hosting), esc(d.support), ends, d.links.map(esc).join(", "),
        `<div class="mods">${d.modules.map(m => `<span class="tag-mod">${esc(m)}</span>`).join("")}</div>`];
    }));
}

/* ---------- Aheeva 10 upgrade ---------- */
function upgradeStatus(id) {
  const u = UPGRADES[id];
  if (u.state === "live") return { cls: "ok", text: "Live", progress: 100, color: COL.lime, note: `On Aheeva 10 since ${fmtDate(u.since)}` };
  const d = daysTo(u.target);
  if (u.state === "upgrading") {
    const risk = u.progress < 80 && d <= 30;
    return { cls: risk ? "warn" : "ok", text: risk ? "At risk" : "Upgrading", progress: u.progress, risk, color: risk ? COL.amber : COL.orange,
      note: `Go-live ${fmtDate(u.target)}${d >= 0 ? `, in ${d} days` : ", overdue"}` };
  }
  return { cls: "plain", text: "Planned", progress: 0, color: COL.grey, note: `Planned for ${fmtDate(u.target)}` };
}

function renderUpgrade() {
  const done = CLIENTS.filter(c => UPGRADES[c.id].state === "live").length;
  byId("ahUpgradeSub").textContent = `${done} of ${CLIENTS.length} clients are live on Aheeva 10. An upgrade that is under 80% done with 30 days or less to go is marked at risk.`;
  byId("ahUpgrade").innerHTML = CLIENTS.map(c => {
    const s = upgradeStatus(c.id);
    return rankRow(c.name, s.note, s.progress, s.color, `${s.progress}%`, s.text);
  }).join("");
}

/* ---------- Exodus AI ---------- */
const modelDue = m => m.change <= -3 || -daysTo(m.retrained) > 60;

function renderExodus() {
  const due = EXODUS_MODELS.filter(modelDue).length;
  const rate = (EXODUS_TODAY.accepted / EXODUS_TODAY.suggestions) * 100;
  byId("exBanner").innerHTML = `<div class="co-banner" data-company="exahtech">${coLogo("exodus", "lg")}<p>AI that predicts behaviour and recommends the next best action.</p></div>`;
  byId("exKpis").innerHTML =
    mkKpi("Suggestions today", EXODUS_TODAY.suggestions.toLocaleString("en-ZA"), "", "Next best actions offered") +
    mkKpi("Accepted", rate.toFixed(0), "%", `${EXODUS_TODAY.accepted.toLocaleString("en-ZA")} taken up`) +
    mkKpi("Handle time change", EXODUS_TODAY.handleTimeChange.toFixed(1), "min", "When the advice is followed") +
    mkKpi("Models in production", EXODUS_MODELS.length, "", "Predicting and recommending") +
    mkKpi("Need retraining", due, "", "Drifting or out of date", due > 0);

  byId("exModels").innerHTML = table(
    ["Model", "What it does", "Clients", "Score", "This month", "Last retrained", "Status"],
    EXODUS_MODELS.map(m => [`<strong>${esc(m.name)}</strong>`, esc(m.about), String(m.clients),
      `${m.score}% <span class="muted">${esc(m.measure)}</span>`, `${m.change > 0 ? "+" : ""}${m.change} pts`,
      `${fmtDate(m.retrained)} <span class="muted">${-daysTo(m.retrained)} days ago</span>`,
      modelDue(m) ? pill("warn", "Retrain due") : pill("ok", "Healthy")]));

  byId("exClients").innerHTML = [...CLIENTS].sort((a, b) => EXODUS_ACCEPT[b.id] - EXODUS_ACCEPT[a.id]).map(c => {
    const v = EXODUS_ACCEPT[c.id];
    return rankRow(c.name, c.sector, v, v >= 70 ? COL.lime : v >= 60 ? COL.amber : COL.red, `${v}%`, "suggestions accepted");
  }).join("");
  animateBars("#view-exodus .rank-bar i");
}

/* ---------- Product deep dives ---------- */
function renderDeepDives() {
  const n = x => x.toLocaleString("en-ZA");
  const panel = (line, title, about, body) => `
    <div class="panel line-panel" data-line="${line}">
      <h2><span class="ico">${ICONS[line]}</span>${esc(title)}</h2>
      <p class="sub">${esc(about)}</p>
      ${body}
    </div>`;
  const status = cls => pill(cls, STATUS_TEXT[cls]);

  const dial = table(["Campaign", "Client", "Dialled today", "Answer rate", "Right-party contact", "Dialer abandon", "Status"],
    DIALIQ.map(d => [`<strong>${esc(d.name)}</strong>`, esc(clientName(d.client)), n(d.dialled), `${d.answer}%`, `${d.contact}%`, `${d.abandon}%`,
      status(d.abandon > 3 ? "bad" : d.abandon > 2 ? "warn" : "ok")]));

  const cli = table(["Client", "Numbers in pool", "Flagged as spam-likely", "Reputation score", "Rotated today", "Status"],
    CLI_POOLS.map(p => {
      const share = (p.flagged / p.numbers) * 100;
      return [`<strong>${esc(clientName(p.client))}</strong>`, n(p.numbers), `${p.flagged} <span class="muted">(${share.toFixed(1)}%)</span>`,
        `${p.score} of 100`, String(p.rotated), status(share > 10 ? "bad" : share > 5 || p.score < 80 ? "warn" : "ok")];
    }));

  const auth = table(["Client", "Calls verified", "Success rate", "Time to verify", "Spoofs stopped", "Status"],
    Object.entries(AUTHENTICALL).map(([id, a]) => {
      const u = SERVICE_USAGE[id].optimize;
      return [`<strong>${esc(clientName(id))}</strong>`, n(u.verified), `${a.success}%`, `${a.ms} ms`, n(u.blocked),
        status(a.success < 95 ? "bad" : a.success < 97 || a.ms > 300 ? "warn" : "ok")];
    }));

  const teams = table(["Client", "Seats", "Active today", "Call quality", "Failed calls", "Status"],
    Object.entries(TEAMSCALLER).map(([id, t]) => {
      const u = SERVICE_USAGE[id].communicate;
      return [`<strong>${esc(clientName(id))}</strong>`, n(u.seats), n(t.activeToday), `${u.mos.toFixed(1)} of 5`, `${t.failed}%`,
        status(t.failed > 3 || u.mos < 3.6 ? "bad" : t.failed > 2 || u.mos < 4 ? "warn" : "ok")];
    }));

  const rec = table(["Client", "Calls recorded", "Aim", "Status"],
    CLIENTS.map(c => ({ c, s: lineStatus(c, "optimize") })).filter(r => r.s.used)
      .map(r => [`<strong>${esc(r.c.name)}</strong>`, `${r.s.u.recorded}%`, "98% or more", status(r.s.cls)]));

  byId("ahProducts").innerHTML =
    panel("optimize", "Dial IQ", "Outbound campaigns. Calls the dialer abandons should stay under 3%.", dial) +
    panel("optimize", "Recording and quality monitoring", "Recorded calls can be scored by a quality analyst. Aim to record 98% or more.", rec);

  byId("btDeep").innerHTML =
    panel("optimize", "CLI Manager", "The phone numbers customers see. A flagged number is one labelled spam-likely on handsets.", cli) +
    panel("optimize", "AuthentiCall", "Number verification, so customers know a call really is from the client.", auth) +
    panel("communicate", "TeamsCaller", "Calling inside Microsoft Teams.", teams);
}

/* ---------- Regions and time zones ---------- */
const DAY_INDEX = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
const fmtH = x => { const t = ((Math.round(x * 60) % 1440) + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };

function dayText(days) {
  const key = days.join("");
  if (key === "12345") return "Mon to Fri";
  if (key === "123456") return "Mon to Sat";
  if (days.length === 7) return "Every day";
  return days.map(d => Object.keys(DAY_INDEX)[d - 1]).join(", ");
}

// Is the client open at this moment, in their own time zone?
function isOpenNow(loc) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: loc.tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).map(x => [x.type, x.value])
  );
  const h = Number(p.hour) + Number(p.minute) / 60;
  return loc.days.includes(DAY_INDEX[p.weekday]) && h >= loc.hours[0] && h < loc.hours[1];
}

// The client's open hours expressed in Johannesburg time, and how much of that the Johannesburg shifts cover.
function coverage(loc) {
  const shift = (tzOffsetMin(TIMEZONE) - tzOffsetMin(loc.tz)) / 60; // hours to add to local time to get SAST
  const s = loc.hours[0] + shift;
  const e = loc.hours[1] + shift;
  const overlap = Math.max(0, Math.min(e, HOME_HOURS[1]) - Math.max(s, HOME_HOURS[0]));
  const gap = e - s - overlap;
  return { s, e, overlap, gap, cls: overlap === 0 ? "bad" : gap > 0.01 ? "warn" : "ok" };
}

function renderRegions() {
  byId("clRegions").innerHTML = table(
    ["Client", "Country", "Local time", "Open hours (local)", "Right now", "Same hours in SAST", "Johannesburg cover"],
    CLIENTS.map(c => {
      const l = LOCATIONS[c.id];
      const cv = coverage(l);
      return [`<strong>${esc(c.name)}</strong>`,
        `${esc(l.country)}<div class="muted cell-sub">${esc(l.region)}</div>`,
        `${timeIn(l.tz)} <span class="muted">${esc(tzLabel(l.tz))}</span>`,
        `${nb(`${fmtH(l.hours[0])} to ${fmtH(l.hours[1])}`)}<div class="muted cell-sub">${dayText(l.days)}</div>`,
        isOpenNow(l) ? pill("ok", "Open") : pill("plain", "Closed"),
        nb(`${fmtH(cv.s)} to ${fmtH(cv.e)}`),
        cv.cls === "ok" ? pill("ok", "Fully covered") : cv.cls === "warn" ? pill("warn", `${+cv.gap.toFixed(1)} h not covered`) : pill("bad", "Not covered")];
    }));
}

function renderRegionTiles() {
  const total = CLIENTS.reduce((s, c) => s + c.contacts, 0);
  byId("ovRegions").innerHTML = REGIONS.map(r => {
    const cs = CLIENTS.filter(c => LOCATIONS[c.id].region === r);
    if (!cs.length) return mkKpi(esc(r), 0, "clients", "No clients yet");
    const cities = [...new Map(cs.map(c => [LOCATIONS[c.id].city, LOCATIONS[c.id].tz])).entries()];
    const share = (cs.reduce((s, c) => s + c.contacts, 0) / total) * 100;
    return mkKpi(esc(r), cs.length, cs.length === 1 ? "client" : "clients",
      `${fmtPct(share)} of contacts · ${cities.map(([city, tz]) => `${esc(city)} ${timeIn(tz)}`).join(", ")}`,
      worst(cs.map(c => clientOverall(c).cls)) !== "ok");
  }).join("");
}

// Keep the clocks moving while a view is open.
setInterval(() => {
  if (!byId("view-overview").hidden) renderRegionTiles();
  if (!byId("view-clients").hidden) renderRegions();
}, 30000);

/* ---------- The three businesses ---------- */
const navIcon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${NAV_ICONS[name]}</svg>`;
const ownerTag = owner => coLogo(owner, "xs");
const productsOf = owner => SYSTEMS.filter(s => s.owner === owner);
const lineNameOf = id => (SERVICE_LINES.find(l => l.id === id) || { name: id }).name;

function productHealth(owner) {
  const items = productsOf(owner);
  return {
    items,
    healthy: items.filter(s => s.status === "ok").length,
    cls: items.some(s => s.status === "down") ? "bad" : items.some(s => s.status !== "ok") ? "warn" : "ok"
  };
}

function healthTable(owner) {
  const label = { ok: ["ok", "Healthy"], degraded: ["warn", "Degraded"], down: ["bad", "Down"] };
  return table(["Product", "Service line", "Status", "Uptime (30 days)", "Response time", "Note"],
    productsOf(owner).map(s => [`<strong>${esc(s.name)}</strong>`, esc(lineNameOf(s.line)), pill(...label[s.status]), `${s.uptime}%`, esc(s.latency), esc(s.note)]), "wrap-last");
}

// One card for each business, shown on the overview. Each opens that business's section.
function companyCards() {
  const t = totals();
  const live = CLIENTS.filter(c => UPGRADES[c.id].state === "live").length;
  const ah = productHealth("aheeva");
  const bt = productHealth("bulltech");
  const lineCls = ids => ids.flatMap(id => CLIENTS.map(c => lineStatus(c, id)).filter(s => s.used).map(s => s.cls));
  const sumUsage = (id, f) => CLIENTS.reduce((s, c) => s + (((SERVICE_USAGE[c.id] || {})[id]) ? f(SERVICE_USAGE[c.id][id]) : 0), 0);
  const peak = sumUsage("connect", u => u.peak);
  const cap = sumUsage("connect", u => u.channels);
  const due = EXODUS_MODELS.filter(modelDue).length;
  const rate = (EXODUS_TODAY.accepted / EXODUS_TODAY.suggestions) * 100;

  const card = (company, icon, name, about, big, bigLabel, stats, cls, healthText, go, goLabel) => {
    const logoCard = company === "aheeva" || company === "bulltech" || name === "Exodus AI";
    const logoKey = name === "Exodus AI" ? "exodus" : company;
    return `
    <article class="line-card" data-company="${company}">
      ${logoCard
        ? `<header class="co-head"><h3>${coLogo(logoKey, "md")}</h3><p>${esc(about)}</p></header>`
        : `<header><span class="ico">${navIcon(icon)}</span><div><h3>${esc(name)}</h3><p>${esc(about)}</p></div></header>`}
      <div class="lc-big"><b>${big}</b><span>${bigLabel}</span></div>
      <dl class="lc-stats">${stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
      <footer class="col">
        <div class="lc-foot-row">${pill(cls, STATUS_TEXT[cls])}<span>${healthText}</span></div>
        <button type="button" class="btn ghost go" data-go="${go}">${logoCard ? `Open ${coLogo(logoKey, "xs")}` : goLabel}</button>
      </footer>
    </article>`;
  };

  return card("aheeva", "headset", "Aheeva", COMPANIES.aheeva.about,
      `${live} of ${CLIENTS.length}`, "clients live on Aheeva 10",
      [["Contacts", t.contacts.toLocaleString("en-ZA")], ["Resolved by AI", fmtPct(t.containment)], ["AI agents", AGENTS.filter(a => a.type === "ai").length]],
      worst([ah.cls, ...lineCls(["engage"])]), `${ah.healthy} of ${ah.items.length} products healthy`, "aheeva", "Open Aheeva") +
    card("bulltech", "radio", "BullTech", COMPANIES.bulltech.about,
      fmtPct(cap ? (peak / cap) * 100 : 0), "of channels used at peak",
      [["Seats", sumUsage("communicate", u => u.seats).toLocaleString("en-ZA")], ["Spoofs stopped", sumUsage("optimize", u => u.blocked).toLocaleString("en-ZA")], ["Numbers", sumUsage("connect", u => u.numbers).toLocaleString("en-ZA")]],
      worst([bt.cls, ...lineCls(["communicate", "connect"])]), `${bt.healthy} of ${bt.items.length} products healthy`, "bulltech", "Open BullTech") +
    card("exahtech", "spark", "Exodus AI", "AI that predicts behaviour and recommends the next best action",
      fmtPct(rate), "of next best actions accepted",
      [["Models", EXODUS_MODELS.length], ["Need retraining", due], ["Suggestions today", EXODUS_TODAY.suggestions.toLocaleString("en-ZA")]],
      due ? "warn" : "ok", `${EXODUS_MODELS.length - due} of ${EXODUS_MODELS.length} models healthy`, "exodus", "Open Exodus AI");
}

const coBanner = company => `<div class="co-banner" data-company="${company}">${coLogo(company, "lg")}<p>${esc(COMPANIES[company].about)}</p></div>`;

/* ---------- Aheeva ---------- */
function renderAheeva() {
  byId("ahBanner").innerHTML = coBanner("aheeva");
  const t = totals();
  const live = CLIENTS.filter(c => UPGRADES[c.id].state === "live").length;
  const h = productHealth("aheeva");
  const meeting = CLIENTS.filter(c => c.sl >= c.slTarget).length;
  const ai = AGENTS.filter(a => a.type === "ai");
  byId("ahKpis").innerHTML =
    mkKpi("Live on Aheeva 10", live, `of ${CLIENTS.length}`, "Clients on the current platform", live < CLIENTS.length) +
    mkKpi("Contacts this month", t.contacts.toLocaleString("en-ZA"), "", `${t.human.toLocaleString("en-ZA")} handled by people`) +
    mkKpi("Resolved by AI", t.containment.toFixed(0), "%", "No person needed") +
    mkKpi("Clients meeting target", meeting, `of ${CLIENTS.length}`, "Service level against contract", meeting < CLIENTS.length) +
    mkKpi("AI agents", ai.length, "", `${ai.filter(a => a.status !== "offline").length} working now`) +
    mkKpi("Products healthy", h.healthy, `of ${h.items.length}`, "Aheeva products", h.healthy < h.items.length);

  renderUpgrade();
  byId("ahEngage").innerHTML = lineTable("engage");
  renderDeepDives();
  byId("ahHealth").innerHTML = healthTable("aheeva");
  animateBars("#view-aheeva .rank-bar i");
}

/* ---------- BullTech ---------- */
function renderBullTech() {
  byId("btBanner").innerHTML = coBanner("bulltech");
  const h = productHealth("bulltech");
  const sumUsage = (id, f) => CLIENTS.reduce((s, c) => s + (((SERVICE_USAGE[c.id] || {})[id]) ? f(SERVICE_USAGE[c.id][id]) : 0), 0);
  const peak = sumUsage("connect", u => u.peak);
  const cap = sumUsage("connect", u => u.channels);
  const n = x => x.toLocaleString("en-ZA");
  byId("btKpis").innerHTML =
    mkKpi("Active seats", n(sumUsage("communicate", u => u.seats)), "", "BTVoice and TeamsCaller") +
    mkKpi("Voice minutes", `${Math.round(sumUsage("communicate", u => u.minutes) / 1000)}k`, "", "This month") +
    mkKpi("Channels at peak", cap ? ((peak / cap) * 100).toFixed(0) : 0, "%", `${peak} of ${cap} in use at once`, cap && peak / cap > 0.8) +
    mkKpi("Numbers managed", n(sumUsage("connect", u => u.numbers)), "", `${sumUsage("connect", u => u.ports)} porting requests open`) +
    mkKpi("Spoofs stopped", n(sumUsage("optimize", u => u.blocked)), "", "By AuthentiCall") +
    mkKpi("Products healthy", h.healthy, `of ${h.items.length}`, "BullTech products", h.healthy < h.items.length);

  byId("btCommunicate").innerHTML = lineTable("communicate");
  byId("btConnect").innerHTML = lineTable("connect");
  byId("btHealth").innerHTML = healthTable("bulltech");
}

const renderBtProducts = () => renderDeepDives();

/* ---------- Start ---------- */
const startView = location.hash.slice(1);
loadDefaultIntervals().then(() => {
  renderWfm();
  showView(VIEW_RENDERERS[startView] ? startView : "overview", { scroll: false, focus: false });
});
