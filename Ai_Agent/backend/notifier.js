// Emails alerts as they appear, and a short summary each morning. It runs inside the dashboard server, once a minute.
// Rules: an alert is emailed once. Snoozed and handled alerts stay quiet (a snooze that ends sends the alert again if it is still there).
// An alert that goes away for CLEAR_MINUTES and then comes back counts as new. What was sent is kept in MongoDB, so a restart sends nothing twice.
// Nothing is sent until the email account is set up (see mailer.js). The first check after setup only records what is already open.
const mailer = require("./mailer");
const audit = require("./audit");
const { GROUPS, loadSnapshot, suppressions, staffingGaps } = require("./alerts-engine");
const { Recipient, AlertSent, NotifyState } = require("./models");

const TZ = "Africa/Johannesburg";
const CLEAR_MINUTES = Number(process.env.NOTIFY_CLEAR_MINUTES) || 60;
const RETRY_AFTER_FAIL_MS = 5 * 60 * 1000;
const SEV_TEXT = { bad: "Action needed", warn: "At risk" };

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const link = () => (process.env.DASHBOARD_URL ? `\nOpen the dashboard: ${process.env.DASHBOARD_URL}` : "");
const sevOk = (r, a) => r.minSeverity !== "bad" || a.sev === "bad";
const wants = (r, a) => (r.types || []).includes(a.group) && sevOk(r, a);

/* ---------- The emails ---------- */
function alertEmail(alerts) {
  const bad = alerts.filter(a => a.sev === "bad").length;
  const subject = alerts.length === 1
    ? `${SEV_TEXT[alerts[0].sev]}: ${alerts[0].area}, ${alerts[0].who}`
    : `${alerts.length} new alerts${bad ? ` (${bad} need action)` : ""}`;
  const line = a => `${SEV_TEXT[a.sev].toUpperCase()}  ${a.area} - ${a.who}\n${a.text}`;
  const text = alerts.map(line).join("\n\n") + "\n" + link() + "\n\nYou get these because of your choices on the dashboard's Settings page.";
  const html = alerts.map(a => `<p style="margin:0 0 12px"><strong style="color:${a.sev === "bad" ? "#b3261e" : "#9a6700"}">${SEV_TEXT[a.sev]}</strong> · <strong>${esc(a.area)}</strong> · ${esc(a.who)}<br>${esc(a.text)}</p>`).join("")
    + (process.env.DASHBOARD_URL ? `<p><a href="${esc(process.env.DASHBOARD_URL)}">Open the dashboard</a></p>` : "")
    + `<p style="color:#666;font-size:12px">You get these because of your choices on the dashboard's Settings page.</p>`;
  return { subject, text, html };
}

function summaryEmail(recipient, snap, suppressed, now) {
  const d = snap.d;
  const date = now.toLocaleDateString("en-ZA", { timeZone: TZ, day: "numeric", month: "long" });
  const hour = Number(now.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }));
  const mine = snap.alerts.filter(a => !suppressed.has(a.key) && wants(recipient, a));
  const rows = snap.rawIntervals;
  const done = rows.filter(r => r.actual !== null && r.loggedIn !== null && r.required !== null);
  const contacts = done.reduce((s, r) => s + r.actual, 0);
  const forecast = done.reduce((s, r) => s + (r.forecast || 0), 0);
  const shortCount = done.filter(r => r.loggedIn < r.required).length;
  const dayLabel = hour < 8 ? "Yesterday" : "So far today";
  const meeting = d.CLIENTS.filter(c => c.sl >= c.slTarget).length;

  const sections = [];   // [title, [lines]]
  sections.push([`${dayLabel}`, done.length
    ? [`${contacts.toLocaleString("en-ZA")} contacts handled (forecast ${Math.round(forecast).toLocaleString("en-ZA")}).`,
       shortCount ? `${shortCount} of ${done.length} intervals were short-staffed.` : "Every interval had enough people logged in.",
       `${meeting} of ${d.CLIENTS.length} clients are meeting their service level target this month.`]
    : ["No interval results yet."]]);
  if ((recipient.types || []).includes("staffing")) {
    const gaps = staffingGaps(rows);
    sections.push(["Expected staffing gaps today", gaps.length ? gaps.map(g => `${g.from} to ${g.to}: short by ${g.short} ${g.short === 1 ? "person" : "people"}`) : ["No gaps expected: scheduled staff cover what is required."]]);
  }
  sections.push([`Open alerts (${mine.length})`, mine.length
    ? mine.slice(0, 12).map(a => `${SEV_TEXT[a.sev]}: ${a.area}, ${a.who}. ${a.text}`).concat(mine.length > 12 ? [`...and ${mine.length - 12} more on the dashboard.`] : [])
    : ["Nothing needs attention for the alert types you chose."]]);

  const text = sections.map(([t, ls]) => `${t.toUpperCase()}\n${ls.map(l => "- " + l).join("\n")}`).join("\n\n") + "\n" + link();
  const html = sections.map(([t, ls]) => `<h3 style="margin:16px 0 6px">${esc(t)}</h3><ul style="margin:0;padding-left:18px">${ls.map(l => `<li>${esc(l)}</li>`).join("")}</ul>`).join("")
    + (process.env.DASHBOARD_URL ? `<p><a href="${esc(process.env.DASHBOARD_URL)}">Open the dashboard</a></p>` : "");
  return { subject: `ExAhTech morning summary, ${date}`, text, html };
}

/* ---------- Bookkeeping ---------- */
/** People who have just been added or switched on should not get a flood: mark everything open as already sent to them. */
async function catchUp(emails) {
  if (emails.length) await AlertSent.updateMany({}, { $addToSet: { sentTo: { $each: emails } } });
}

const failedAt = new Map();   // email -> time of the last failed send, so a broken mailbox is not hammered every minute
const coolingDown = (email, now) => failedAt.has(email) && now - failedAt.get(email) < RETRY_AFTER_FAIL_MS;

async function deliver(recipient, mail, action, detail, now) {
  try {
    await mailer.send({ to: recipient.email, ...mail });
    failedAt.delete(recipient.email);
    audit.record(null, action, { who: "system", detail: `${detail} -> ${recipient.email}` });
    return true;
  } catch (err) {
    failedAt.set(recipient.email, now.getTime());
    console.error(`Email to ${recipient.email} failed: ${err.message}`);
    audit.record(null, action, { who: "system", ok: false, detail: `${detail} -> ${recipient.email}: ${err.message}` });
    return false;
  }
}

/* ---------- The check ---------- */
async function sendAlerts(snap, supp, recipients, now, result) {
  const keys = snap.alerts.map(a => a.key);
  const sent = new Map((await AlertSent.find({ key: { $in: keys } }).lean()).map(r => [r.key, r.sentTo || []]));
  for (const r of recipients) {
    if (coolingDown(r.email, now)) continue;
    const pending = snap.alerts.filter(a => !supp.has(a.key) && wants(r, a) && !(sent.get(a.key) || []).includes(r.email));
    if (!pending.length) continue;
    const ok = await deliver(r, alertEmail(pending), "notify.alert_sent", `${pending.length} alert(s): ${pending.map(a => a.key).join("; ")}`, now);
    if (ok) {
      await AlertSent.updateMany({ key: { $in: pending.map(a => a.key) } }, { $addToSet: { sentTo: r.email } });
      result.sent += pending.length;
    } else result.failed++;
  }
}

async function sendSummaries(snap, supp, recipients, now, result) {
  const at = process.env.SUMMARY_TIME || "07:30";
  const toMin = hhmm => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
  const local = now.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const late = toMin(local) - toMin(at);
  const lateLimit = (Number(process.env.SUMMARY_LATE_HOURS) || 4) * 60;
  if (late < 0 || late > lateLimit) return;                       // not time yet, or the server was off so long that a "morning" summary would be odd
  const today = now.toLocaleDateString("en-CA", { timeZone: TZ });
  let state = await NotifyState.findById("state").lean();
  const done = state && state.summaryDate === today ? state.summarySentTo || [] : [];
  for (const r of recipients.filter(x => x.dailySummary && !done.includes(x.email))) {
    if (coolingDown(r.email, now)) continue;
    const ok = await deliver(r, summaryEmail(r, snap, supp, now), "notify.summary_sent", `summary ${today}`, now);
    if (!ok) { result.failed++; continue; }
    await NotifyState.updateOne({ _id: "state" }, state && state.summaryDate === today
      ? { $addToSet: { summarySentTo: r.email } }
      : { $set: { summaryDate: today, summarySentTo: [r.email] } }, { upsert: true });
    state = { summaryDate: today };
    result.summaries++;
  }
}

let running = false;

/** One check. Called every minute; exported so tests can run it with a chosen time. */
async function tick(now = new Date()) {
  const result = { sent: 0, summaries: 0, failed: 0, skipped: "" };
  if (!mailer.configured()) return { ...result, skipped: "email is not set up" };
  if (running) return { ...result, skipped: "already running" };
  running = true;
  try {
    const snap = await loadSnapshot();
    if (!snap) return { ...result, skipped: "no data in the database" };
    const supp = await suppressions(now);
    const recipients = await Recipient.find({ enabled: true }).lean();
    const keys = snap.alerts.map(a => a.key);

    // What is open now. Alerts that have been gone for a while are forgotten, so if one returns it is new.
    await AlertSent.deleteMany({ key: { $nin: keys }, lastSeenAt: { $lt: new Date(now - CLEAR_MINUTES * 60000) } });
    if (keys.length) {
      await AlertSent.bulkWrite(keys.map(key => ({ updateOne: { filter: { key }, update: { $set: { lastSeenAt: now }, $setOnInsert: { sentTo: [], firstSeenAt: now } }, upsert: true } })));
    }

    // First check ever: record what is already open, so nobody is flooded with old alerts.
    const state = await NotifyState.findById("state").lean();
    if (!state || !state.baselinedAt) {
      await catchUp(recipients.map(r => r.email));
      await NotifyState.updateOne({ _id: "state" }, { $set: { baselinedAt: now } }, { upsert: true });
      return { ...result, skipped: "first check: recorded the alerts that are already open" };
    }

    // A snoozed alert is sent again if it is still there when the snooze ends.
    const snoozed = [...supp.values()].filter(s => s.status === "snoozed").map(s => s.key);
    if (snoozed.length) await AlertSent.updateMany({ key: { $in: snoozed } }, { $set: { sentTo: [] } });

    await sendAlerts(snap, supp, recipients, now, result);
    await sendSummaries(snap, supp, recipients, now, result);
    return result;
  } finally {
    running = false;
  }
}

let timer = null;
function start() {
  if (timer) return;
  if (!mailer.configured()) {
    console.log("Email alerts are off. To turn them on, set SMTP_HOST and MAIL_FROM in backend/.env (or NOTIFY_DRY_RUN=1 to test without sending).");
    return;
  }
  console.log(`Email alerts are on${mailer.dryRun() ? " (dry run: nothing is really sent)" : ""}. Morning summary at ${process.env.SUMMARY_TIME || "07:30"} Johannesburg time.`);
  const run = () => tick().then(r => { if (r.sent || r.summaries || r.failed) console.log(`Notifier: ${r.sent} alert(s) sent, ${r.summaries} summary(ies) sent, ${r.failed} failed.`); })
    .catch(err => console.error("Notifier check failed: " + err.message));
  setTimeout(run, 10000);
  timer = setInterval(run, 60000);
}
function stop() { if (timer) clearInterval(timer); timer = null; }

/** A test email to someone on the list, so they can see what an alert looks like. */
async function sendTest(recipient) {
  const mail = alertEmail([{ sev: "warn", area: "Test", who: "ExAhTech dashboard", text: "This is a test. If you can read it, alert emails will reach you." }]);
  mail.subject = "Test: " + mail.subject;
  await mailer.send({ to: recipient.email, ...mail });
}

module.exports = { start, stop, tick, catchUp, sendTest, alertEmail, summaryEmail, GROUPS };
