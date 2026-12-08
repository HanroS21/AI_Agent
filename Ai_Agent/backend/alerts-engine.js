// Works out the alerts on the server, so they exist even when nobody has the dashboard open.
// This is a port of Calc.buildAlerts (angular-app/src/app/core/calc.ts). If you change the rules there, change them here too:
// test/notify.test.js checks a few of them. The numbers come from the same createData() and util.ts the dashboard uses.
const { createData } = require("../angular-app/src/app/core/sample-data.ts");
const { DEFAULT_SETTINGS } = require("../angular-app/src/app/core/settings.ts");
const { daysTo, fmtDate, fmtH, tzOffsetMin } = require("../angular-app/src/app/core/util.ts");
const { Dataset, Interval, AlertState } = require("./models");

// Which kind of alert belongs to which group. People choose groups, not individual alert types.
const GROUPS = {
  staffing: { label: "Staffing and coverage", areas: ["Staffing", "Coverage", "People"] },
  contracts: { label: "Contracts and support dates", areas: ["Contract renewal", "Support contract", "Aheeva 10 upgrade"] },
  service: { label: "Service level and escalations", areas: ["Service level", "Abandoned contacts", "Engage", "Escalation"] },
  incidents: { label: "Incidents and products", areas: ["Systems", "Communicate", "Connect", "Optimize", "Dial IQ", "CLI Manager", "AuthentiCall", "TeamsCaller"] },
  ai: { label: "AI quality", areas: ["Exodus AI", "AI quality"] }
};
const groupOf = area => Object.keys(GROUPS).find(g => GROUPS[g].areas.includes(area)) || "incidents";

/** The same name the dashboard gives an alert, so "handled" and "snoozed" apply here too. */
const alertKey = a => (a.id ? `${a.area}|${a.who}|${a.id}` : `${a.area}|${a.who}`);

const RANK = { ok: 0, warn: 1, bad: 2 };
const STATUS_TEXT = { ok: "Healthy", warn: "At risk", bad: "Action needed" };
const worst = list => list.reduce((w, c) => (RANK[c] > RANK[w] ? c : w), "ok");

function settingsOf(d) {
  const mine = Object.fromEntries(Object.entries(d.SETTINGS || {}).filter(([k, v]) => k in DEFAULT_SETTINGS && typeof v === "number" && Number.isFinite(v)));
  return { ...DEFAULT_SETTINGS, ...mine };
}

/** Only intervals up to the current Johannesburg time keep their actual and logged-in numbers (same as WfmService.untilNow). */
function intervalsUntilNow(d, rows) {
  return rows.map((r, i) => {
    const row = r.forecast === null ? r : { ...r, required: d.requiredFor(r.forecast) };
    return i <= d.NOW_INTERVAL ? row : { ...row, actual: null, loggedIn: null };
  });
}

function buildAlerts(d, intervals) {
  const s = settingsOf(d);
  const out = [];
  const add = (sev, area, who, text, id) => out.push({ sev, area, who, text, id });

  const mkStatus = (cls, extra = {}) => ({ used: true, cls, text: STATUS_TEXT[cls], ...extra });
  const lineStatus = (c, id) => {
    if (id === "engage") {
      const gap = c.sl - c.slTarget;
      return mkStatus(gap >= 0 ? "ok" : gap >= -s.slRiskBand ? "warn" : "bad");
    }
    const u = (d.SERVICE_USAGE[c.id] || {})[id];
    if (!u) return { used: false };
    if (id === "communicate") return mkStatus(u.mos >= s.mosHealthy ? "ok" : u.mos >= s.mosRisk ? "warn" : "bad", { u });
    if (id === "optimize") return mkStatus(u.recorded >= s.recordHealthy ? "ok" : u.recorded >= s.recordRisk ? "warn" : "bad", { u });
    const util = (u.peak / u.channels) * 100;
    return mkStatus(util > s.chanBad ? "bad" : util >= s.chanRisk || u.asr < s.asrMin ? "warn" : "ok", { util, u });
  };
  const lineAlertText = (id, st) => {
    if (id === "communicate") return `Call quality is ${st.u.mos.toFixed(1)} of 5. Healthy is ${s.mosHealthy.toFixed(1)} or more.`;
    if (id === "optimize") return `Only ${st.u.recorded}% of calls are recorded. Aim for ${s.recordHealthy}% or more.`;
    return `${st.u.peak} of ${st.u.channels} channels were in use at peak (${st.util.toFixed(0)}%).${st.u.asr < s.asrMin ? " The answer rate is low." : " Plan more capacity."}`;
  };
  const supportDays = c => daysTo(d.DEPLOYMENTS[c.id].supportEnds);
  const upgradeStatus = id => {
    const u = d.UPGRADES[id];
    if (u.state === "live") return { risk: false };
    const dd = daysTo(u.target);
    if (u.state === "upgrading") {
      const risk = u.progress < s.upgradeProgress && dd <= s.upgradeDays;
      return { risk, progress: u.progress, note: `Go-live ${fmtDate(u.target)}${dd >= 0 ? `, in ${dd} days` : ", overdue"}` };
    }
    return { risk: false };
  };
  const modelDue = m => m.change <= -s.modelDropPoints || -daysTo(m.retrained) > s.modelRetrainDays;
  const teamsText = () => d.SHIFT_TEAMS.map(t => `${t.name} ${fmtH(t.hours[0])} to ${fmtH(t.hours[1])}`).join(", ");
  const coverage = loc => {
    const toSast = tz => (tzOffsetMin(d.TIMEZONE) - tzOffsetMin(tz)) / 60;
    const st = loc.hours[0] + toSast(loc.tz);
    const e = loc.hours[1] + toSast(loc.tz);
    const pieces = d.SHIFT_TEAMS
      .map(t => [Math.max(st, t.hours[0] + toSast(t.tz)), Math.min(e, t.hours[1] + toSast(t.tz))])
      .filter(p => p[1] > p[0])
      .sort((x, y) => x[0] - y[0]);
    let overlap = 0, end = -Infinity;
    for (const [from, to] of pieces) {
      overlap += Math.max(0, to - Math.max(from, end));
      end = Math.max(end, to);
    }
    const gap = e - st - overlap;
    return { s: st, e, overlap, gap, cls: overlap === 0 ? "bad" : gap > 0.01 ? "warn" : "ok" };
  };

  d.CLIENTS.forEach(c => {
    const gap = c.slTarget - c.sl;
    if (gap > 0) add(gap > s.slRiskBand ? "bad" : "warn", "Service level", c.name, `${c.sl}% this month against a ${c.slTarget}% target, with ${c.breaches} breach${c.breaches === 1 ? "" : "es"} so far.`);
    if (c.abandon > s.abandonAlert) add("warn", "Abandoned contacts", c.name, `${c.abandon}% of contacts were abandoned this month.`);
    const dd = daysTo(c.renewal);
    if (dd >= 0 && dd <= s.renewalDays) add("warn", "Contract renewal", c.name,
      `Contract ends ${fmtDate(c.renewal)}, in ${dd} days. ${gap > 0 ? "Service level is below target, so expect questions." : "Start the renewal talk now."}`);
  });

  d.SERVICE_LINES.filter(l => l.id !== "engage").forEach(l => d.CLIENTS.forEach(c => {
    const st = lineStatus(c, l.id);
    if (st.used && st.cls !== "ok") add(st.cls, l.name, c.name, lineAlertText(l.id, st));
  }));

  d.CLIENTS.forEach(c => {
    const days = supportDays(c);
    const dep = d.DEPLOYMENTS[c.id];
    if (days <= s.supportDays) add(days < 0 ? "bad" : "warn", "Support contract", c.name,
      `${dep.support} support ${days < 0 ? "ended" : "ends"} on ${fmtDate(dep.supportEnds)}${days >= 0 ? `, in ${days} days` : ""}.`);
    const up = upgradeStatus(c.id);
    if (up.risk) add("warn", "Aheeva 10 upgrade", c.name, `${up.progress}% done. ${up.note}.`);
  });
  d.CLIENTS.forEach(c => {
    const l = d.LOCATIONS[c.id];
    const cv = coverage(l);
    if (cv.cls === "ok") return;
    add(cv.cls, "Coverage", c.name,
      `Open ${fmtH(l.hours[0])} to ${fmtH(l.hours[1])} in ${l.city}, which is ${fmtH(cv.s)} to ${fmtH(cv.e)} SAST. ` +
      (cv.overlap === 0 ? "No team is staffed for any of it." : `${+cv.gap.toFixed(1)} hours a day fall outside the staffed shifts (${teamsText()}).`));
  });
  d.DIALIQ.filter(x => x.abandon > s.dialAbandonMax).forEach(x =>
    add("bad", "Dial IQ", d.clientName(x.client), `${x.name} is abandoning ${x.abandon}% of answered calls. Keep it under ${s.dialAbandonMax}%.`, x.name));
  d.CLI_POOLS.forEach(p => {
    const share = (p.flagged / p.numbers) * 100;
    if (share > s.cliFlaggedMax) add("warn", "CLI Manager", d.clientName(p.client), `${p.flagged} of ${p.numbers} numbers are flagged as spam-likely (${share.toFixed(0)}%).`);
  });
  Object.entries(d.AUTHENTICALL).forEach(([id, a]) => {
    if (a.success < s.authSuccessMin) add("warn", "AuthentiCall", d.clientName(id), `Only ${a.success}% of verifications succeed, and each takes ${a.ms} ms.`);
  });
  Object.entries(d.TEAMSCALLER).forEach(([id, t]) => {
    if (t.failed > s.teamsFailedMax) add("warn", "TeamsCaller", d.clientName(id), `${t.failed}% of Teams calls failed today.`);
  });
  d.EXODUS_MODELS.filter(modelDue).forEach(m =>
    add("warn", "Exodus AI", m.name, `${m.change < 0 ? `Score is down ${-m.change} points. ` : ""}Last retrained ${-daysTo(m.retrained)} days ago.`));

  d.SYSTEMS.filter(x => x.status !== "ok").forEach(x =>
    add(x.status === "down" ? "bad" : "warn", "Systems", x.name, `${x.status === "down" ? "Down" : "Degraded"}. ${x.note || "Check the Services tab."}`));

  d.ESCALATIONS.filter(e => e.waitSec > 180).forEach(e =>
    add("bad", "Escalation", d.clientName(e.client), `${e.id} has waited ${Math.floor(e.waitSec / 60)} min ${e.waitSec % 60} s for a person. ${e.reason}.`, e.id));

  const short = intervals.filter(i => i.actual !== null && i.loggedIn !== null && i.required !== null && i.loggedIn < i.required).length;
  if (short > 0) add("warn", "Staffing", "Today", `${short} past interval${short === 1 ? " was" : "s were"} short-staffed. See the Intervals tab.`);

  const P = d.PEOPLE;
  if (P.attrition > P.attritionTarget) add("warn", "People", "Attrition", `${P.attrition}% annualised against a ${P.attritionTarget}% target.`);
  if (P.absenteeism > P.absenteeismTarget) add("warn", "People", "Absenteeism", `${P.absenteeism}% against a ${P.absenteeismTarget}% target.`);

  const flagged = Object.values(d.AI_STATS).reduce((sum, a) => sum + (a.flaggedNow ?? a.flagged), 0);
  if (flagged > s.aiFlaggedMax) add("warn", "AI quality", "AI agents", `${flagged} AI answers were flagged today and are waiting for review.`);

  return out.map(a => ({ ...a, key: alertKey(a), group: groupOf(a.area) })).sort((a, b) => (a.sev === b.sev ? 0 : a.sev === "bad" ? -1 : 1));
}

/** Reads the lists and intervals from MongoDB and returns what the dashboard would show. Null when the database has no data yet. */
async function loadSnapshot() {
  const docs = await Dataset.find().lean();
  if (!docs.length) return null;                                   // an empty database shows sample data in the browser; nobody should be emailed about that
  const d = createData(Object.fromEntries(docs.map(x => [x._id, x.data])));
  const rows = await Interval.find().sort("slot").lean();
  const base = rows.length ? rows.map(({ time, forecast, required, scheduled, actual, loggedIn }) => ({ time, forecast, required, scheduled, actual, loggedIn })) : d.buildDay();
  const intervals = intervalsUntilNow(d, base);
  return { d, intervals, rawIntervals: base.map(r => (r.forecast === null ? r : { ...r, required: d.requiredFor(r.forecast) })), alerts: buildAlerts(d, intervals) };
}

/** Snoozed and handled alerts, as a map of key to { status, until }. Snoozes that have run out are left out. */
async function suppressions(now = new Date()) {
  const rows = await AlertState.find({ $or: [{ status: "handled" }, { until: { $gt: now } }] }).lean();
  return new Map(rows.map(r => [r.key, r]));
}

/** Runs of intervals where fewer people are scheduled than required: [{ from, to, short }]. */
function staffingGaps(rows) {
  const gaps = [];
  let cur = null;
  rows.forEach((r, i) => {
    const miss = r.scheduled !== null && r.required !== null ? r.required - r.scheduled : 0;
    if (miss > 0) {
      const [h, m] = r.time.split(":").map(Number);
      const end = h * 60 + m + 15;
      const to = `${String(Math.floor(end / 60) % 24).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
      if (cur && cur.last === i - 1) { cur.to = to; cur.short = Math.max(cur.short, miss); cur.last = i; }
      else { cur = { from: r.time, to, short: miss, last: i }; gaps.push(cur); }
    }
  });
  return gaps.map(({ from, to, short }) => ({ from, to, short }));
}

module.exports = { GROUPS, groupOf, alertKey, buildAlerts, intervalsUntilNow, loadSnapshot, suppressions, staffingGaps };
