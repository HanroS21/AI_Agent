// ExAhTech API. Sign-in, the dashboard's data from MongoDB, and the dashboard files themselves.
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const QRCode = require("qrcode");
const { Dataset, Interval, User, AlertState, AuditLog } = require("./models");
const auth = require("./auth");
const audit = require("./audit");
const totp = require("./totp");
const keys = require("./keys");

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/exahtech";

const secretBox = keys.box();
const signer = keys.signer();

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", "loopback");

// Plain protective headers on every response.
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Cache-Control": req.path.startsWith("/api") ? "no-store" : "no-cache"
  });
  // Tells browsers to use HTTPS for this site from now on. Only turn it on (HSTS=1 in .env) once a real certificate is in place:
  // with a self-signed certificate it would stop the browser from letting you click through the warning.
  if (req.secure && process.env.HSTS === "1") res.set("Strict-Transport-Security", "max-age=15552000");
  next();
});
// Only pages served from this computer may call the API, and they may send the sign-in cookie.
app.use(cors({ origin: [/^https?:\/\/localhost(:\d+)?$/, /^https?:\/\/127\.0\.0\.1(:\d+)?$/], credentials: true }));
app.use(express.json({ limit: "2mb" }));

const wrap = fn => (req, res, next) => fn(req, res, next).catch(err => res.status(500).json({ error: err.message }));
const admin = auth.requireRole("admin");
const manager = auth.requireRole("manager", "admin");

// Managers can write the settings, so check they really are just named numbers.
function validSettings(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const names = Object.keys(data);
  return names.length <= 60 && names.every(k => /^[A-Za-z]{1,40}$/.test(k) && typeof data[k] === "number" && Number.isFinite(data[k]) && Math.abs(data[k]) <= 1e6);
}

app.use("/api", auth.loadUser, auth.requireSameSiteHeader);

app.get("/api/health", (req, res) => res.json({ ok: true, database: mongoose.connection.readyState === 1 ? "connected" : "not connected" }));

/* ---------- Sign in and out ---------- */
const statusOf = user => ({ user: auth.publicUser(user), restrictions: auth.restrictionsOf(user) });

async function finishSignIn(req, res, user, how) {
  user.lastLoginAt = new Date();
  await user.save();
  await auth.startSession(req, res, user);
  audit.record(req, "login.ok", { who: user.username, role: user.role, detail: how });
  res.json(statusOf(user));
}

app.post("/api/auth/login", wrap(async (req, res) => {
  const username = String(req.body.username || "").trim().toLowerCase().slice(0, 100);
  const password = String(req.body.password || "");
  if (auth.isLocked(req.ip, username)) {
    audit.record(req, "login.blocked", { who: username, ok: false, detail: "too many wrong tries" });
    return res.status(429).json({ error: `Too many wrong tries. Wait ${auth.minutesLeft(req.ip, username)} minutes and try again.` });
  }
  const user = username ? await User.findOne({ username }) : null;
  const ok = await auth.verifyPassword(password, user ? user.passwordHash : auth.DUMMY_HASH);
  if (!user || user.disabled || !ok) {
    auth.recordFail(req.ip, username);
    audit.record(req, "login.failed", { who: username, ok: false, detail: !user ? "unknown username" : user.disabled ? "account disabled" : "wrong password" });
    return res.status(401).json({ error: "Wrong username or password." });
  }
  auth.clearFails(req.ip, username);
  if (user.totpEnabled) {
    // The password was right. A code from the authenticator app is still needed, so no session yet.
    return res.json({ step: "twostep", challenge: signer.sign({ u: String(user._id) }, 5 * 60 * 1000) });
  }
  await finishSignIn(req, res, user, "password");
}));

app.post("/api/auth/login/twostep", wrap(async (req, res) => {
  const note = signer.read(req.body.challenge);
  if (!note) return res.status(401).json({ error: "That sign-in has timed out. Start again.", restart: true });
  const user = await User.findById(note.u);
  if (!user || user.disabled || !user.totpEnabled) return res.status(401).json({ error: "Start again.", restart: true });
  const limitName = "2fa:" + user.username;
  if (auth.isLocked(req.ip, limitName)) {
    audit.record(req, "login.blocked", { who: user.username, ok: false, detail: "too many wrong codes" });
    return res.status(429).json({ error: `Too many wrong codes. Wait ${auth.minutesLeft(req.ip, limitName)} minutes and try again.` });
  }
  if (req.body.recoveryCode) {
    const hash = auth.sha256(auth.normaliseRecovery(req.body.recoveryCode));
    if (user.recoveryHashes.includes(hash)) {
      user.recoveryHashes = user.recoveryHashes.filter(h => h !== hash);   // each recovery code works once
      auth.clearFails(req.ip, limitName);
      audit.record(req, "login.recovery_code", { who: user.username, role: user.role, detail: `${user.recoveryHashes.length} recovery codes left` });
      return finishSignIn(req, res, user, "recovery code");
    }
  } else {
    const step = totp.verify(secretBox.open(user.totpSecretEnc), req.body.code, { lastStep: user.totpLastStep });
    if (step !== null) {
      user.totpLastStep = step;
      auth.clearFails(req.ip, limitName);
      return finishSignIn(req, res, user, "password and code");
    }
  }
  auth.recordFail(req.ip, limitName);
  audit.record(req, "login.twostep_failed", { who: user.username, ok: false, detail: "wrong code" });
  res.status(401).json({ error: "That code is not right. Try the newest code in your app." });
}));

app.post("/api/auth/logout", wrap(async (req, res) => {
  if (req.user) audit.record(req, "logout");
  await auth.endSession(req, res);
  res.json({ ok: true });
}));

// Who is signed in right now, and what they still have to do. Not an error when nobody is, so the page can show the sign-in screen.
app.get("/api/auth/me", (req, res) => res.json(req.user ? statusOf(req.user) : { user: null }));

/* ---------- Account: password and two-step sign-in (open to anyone signed in, even before setup is finished) ---------- */
app.post("/api/auth/change-password", auth.requireLogin, wrap(async (req, res) => {
  const user = req.user;
  const key = "pw:" + user.username;
  if (auth.isLocked(req.ip, key)) return res.status(429).json({ error: `Too many wrong tries. Wait ${auth.minutesLeft(req.ip, key)} minutes.` });
  const current = String(req.body.current || ""), next = String(req.body.next || "");
  if (!(await auth.verifyPassword(current, user.passwordHash))) {
    auth.recordFail(req.ip, key);
    audit.record(req, "password.change_failed", { ok: false, detail: "current password wrong" });
    return res.status(400).json({ error: "Your current password is not right." });
  }
  const problem = auth.checkPasswordRules(next, { username: user.username, displayName: user.displayName });
  if (problem) return res.status(400).json({ error: problem });
  if (next === current) return res.status(400).json({ error: "Choose a password that is different from the old one." });
  auth.clearFails(req.ip, key);
  user.passwordHash = await auth.hashPassword(next);
  user.mustChangePassword = false;
  user.passwordChangedAt = new Date();
  await user.save();
  await auth.endOtherSessions(user._id, req.sessionHash);   // anyone else signed in as this person is signed out
  audit.record(req, "password.changed");
  res.json(statusOf(user));
}));

app.post("/api/auth/2fa/setup", auth.requireLogin, wrap(async (req, res) => {
  const user = req.user;
  if (user.totpEnabled) return res.status(400).json({ error: "Two-step sign-in is already on." });
  const secret = totp.newSecret();
  user.totpSecretEnc = secretBox.seal(secret);   // kept (encrypted) but not active until a code from the app proves it works
  await user.save();
  const url = totp.otpauthUrl(secret, user.username);
  audit.record(req, "2fa.setup_started");
  res.json({ secret: secret.match(/.{1,4}/g).join(" "), otpauthUrl: url, qrImage: await QRCode.toDataURL(url, { margin: 1, width: 220 }) });
}));

app.post("/api/auth/2fa/enable", auth.requireLogin, wrap(async (req, res) => {
  const user = req.user;
  if (user.totpEnabled || !user.totpSecretEnc) return res.status(400).json({ error: "Start the setup again." });
  const key = "2fa:" + user.username;
  if (auth.isLocked(req.ip, key)) return res.status(429).json({ error: `Too many wrong codes. Wait ${auth.minutesLeft(req.ip, key)} minutes.` });
  const step = totp.verify(secretBox.open(user.totpSecretEnc), req.body.code, { lastStep: user.totpLastStep });
  if (step === null) {
    auth.recordFail(req.ip, key);
    audit.record(req, "2fa.enable_failed", { ok: false });
    return res.status(400).json({ error: "That code is not right. Check the newest code in your app." });
  }
  const { plain, hashes } = auth.newRecoveryCodes();
  user.totpEnabled = true;
  user.totpLastStep = step;
  user.recoveryHashes = hashes;
  await user.save();
  auth.clearFails(req.ip, key);
  audit.record(req, "2fa.enabled");
  res.json({ ...statusOf(user), recoveryCodes: plain });
}));

app.post("/api/auth/2fa/disable", auth.requireLogin, wrap(async (req, res) => {
  const user = req.user;
  if (!user.totpEnabled) return res.status(400).json({ error: "Two-step sign-in is not on." });
  if (auth.needs2fa(user)) return res.status(400).json({ error: "Your role must use two-step sign-in, so it cannot be turned off." });
  const key = "2fa:" + user.username;
  if (auth.isLocked(req.ip, key)) return res.status(429).json({ error: `Too many wrong tries. Wait ${auth.minutesLeft(req.ip, key)} minutes.` });
  const passwordOk = await auth.verifyPassword(String(req.body.password || ""), user.passwordHash);
  const codeOk = totp.verify(secretBox.open(user.totpSecretEnc), req.body.code, { lastStep: user.totpLastStep }) !== null;
  if (!passwordOk || !codeOk) {
    auth.recordFail(req.ip, key);
    audit.record(req, "2fa.disable_failed", { ok: false });
    return res.status(400).json({ error: "Type your password and the current code from your app." });
  }
  user.totpEnabled = false;
  user.totpSecretEnc = undefined;
  user.recoveryHashes = [];
  user.totpLastStep = -1;
  await user.save();
  audit.record(req, "2fa.disabled");
  res.json(statusOf(user));
}));

// The person's own recent sign-ins and security changes, so they can spot something they did not do.
app.get("/api/auth/activity", auth.requireLogin, wrap(async (req, res) => {
  const rows = await AuditLog.find({ username: req.user.username, action: /^(login|password|2fa|logout)/ }).sort({ at: -1 }).limit(15).lean();
  res.json(rows.map(({ at, action, ok, ip, userAgent, detail }) => ({ at, action, ok, ip, userAgent, detail })));
}));

/* ---------- Data (sign in and a finished account needed) ---------- */
// All lists at once: { CLIENTS: [...], AGENTS: [...], ... }
app.get("/api/datasets", auth.requireReady, wrap(async (req, res) => {
  const docs = await Dataset.find().lean();
  res.json(Object.fromEntries(docs.map(d => [d._id, d.data])));
}));

// Replace one list: PUT /api/datasets/CLIENTS with { "data": [ ... ] }. Managers can change SETTINGS. Everything else is for admins.
app.put("/api/datasets/:name", auth.requireReady, wrap(async (req, res) => {
  if (!/^[A-Z_]+$/.test(req.params.name)) return res.status(400).json({ error: "Name must be capital letters and underscores." });
  if (req.body.data === undefined) return res.status(400).json({ error: 'Send { "data": ... }.' });
  const allowed = req.params.name === "SETTINGS" ? ["manager", "admin"] : ["admin"];
  if (!allowed.includes(req.user.role)) return res.status(403).json({ error: "Your role cannot do that." });
  if (req.params.name === "SETTINGS" && !validSettings(req.body.data)) return res.status(400).json({ error: "Settings must be a list of numbers." });
  const before = (await Dataset.findById(req.params.name).lean())?.data;
  await Dataset.findByIdAndUpdate(req.params.name, { data: req.body.data }, { upsert: true });
  const changed = req.params.name === "SETTINGS"
    ? Object.keys(req.body.data).filter(k => !before || before[k] !== req.body.data[k]).map(k => `${k}=${req.body.data[k]}`).join(", ") || "no change"
    : "replaced";
  audit.record(req, req.params.name === "SETTINGS" ? "settings.changed" : "data.replaced", { detail: `${req.params.name}: ${changed}` });
  res.json({ ok: true });
}));

// The default interval numbers (backend/data/intervals.csv), for the Intervals page and its reset button. Not part of the public web files.
app.get("/api/default-intervals", auth.requireReady, (req, res) => {
  const file = path.join(__dirname, "data", "intervals.csv");
  if (!fs.existsSync(file)) return res.status(404).json({ error: "There is no default interval file." });
  res.type("text/csv").send(fs.readFileSync(file, "utf8"));
});

app.get("/api/intervals", auth.requireReady, wrap(async (req, res) => {
  const rows = await Interval.find().sort("slot").lean();
  res.json(rows.map(({ time, forecast, required, scheduled, actual, loggedIn }) => ({ time, forecast, required, scheduled, actual, loggedIn })));
}));

// Replace every interval: PUT /api/intervals with { "rows": [ { time, forecast, required, scheduled, actual, loggedIn } ] }
app.put("/api/intervals", admin, wrap(async (req, res) => {
  const rows = req.body.rows;
  if (!Array.isArray(rows) || !rows.length) return res.status(400).json({ error: "Send a non-empty rows array." });
  const docs = rows.map((r, slot) => ({ slot, ...r }));
  try {
    for (const d of docs) await new Interval(d).validate();   // reject the whole file if any row is bad
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  await Interval.deleteMany({});
  await Interval.insertMany(docs);
  audit.record(req, "intervals.replaced", { detail: `${docs.length} intervals` });
  res.json({ ok: true, saved: docs.length });
}));

/* ---------- Alerts that people have snoozed or handled ---------- */
app.get("/api/alerts", auth.requireReady, wrap(async (req, res) => {
  const now = new Date();
  const rows = await AlertState.find({ $or: [{ status: "handled" }, { until: { $gt: now } }] }).lean();
  res.json(rows.map(({ key, status, until, byName, at }) => ({ key, status, until, byName, at })));
}));

// PUT /api/alerts with { key, action: "snooze" | "handled" | "reopen", until?, area?, who? }
app.put("/api/alerts", manager, wrap(async (req, res) => {
  const { key, action, area, who } = req.body || {};
  if (typeof key !== "string" || !key || key.length > 200) return res.status(400).json({ error: "Send the alert key." });
  if (action === "reopen") {
    await AlertState.deleteOne({ key });
    audit.record(req, "alert.reopened", { detail: key });
    return res.json({ ok: true });
  }
  if (action === "handled") {
    await AlertState.findOneAndUpdate({ key }, { status: "handled", until: null, area, who, byName: req.user.displayName, at: new Date() }, { upsert: true });
    audit.record(req, "alert.handled", { detail: key });
    return res.json({ ok: true });
  }
  if (action === "snooze") {
    const until = new Date(req.body.until);
    const latest = Date.now() + 30 * 24 * 60 * 60 * 1000;
    if (Number.isNaN(until.getTime()) || until.getTime() <= Date.now() || until.getTime() > latest) {
      return res.status(400).json({ error: "Choose a time within the next 30 days." });
    }
    await AlertState.findOneAndUpdate({ key }, { status: "snoozed", until, area, who, byName: req.user.displayName, at: new Date() }, { upsert: true });
    audit.record(req, "alert.snoozed", { detail: `${key} until ${until.toISOString()}` });
    return res.json({ ok: true });
  }
  res.status(400).json({ error: "Unknown action." });
}));

/* ---------- Email alerts: who gets what (managers) ---------- */
const mailer = require("./mailer");
const notifier = require("./notifier");
const { Recipient } = require("./models");
const GROUP_KEYS = Object.keys(notifier.GROUPS);
const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const publicRecipient = ({ name, email, enabled, types, minSeverity, dailySummary }) => ({ name, email, enabled, types, minSeverity, dailySummary });

app.get("/api/notify/status", manager, (req, res) => res.json({
  configured: mailer.configured(), dryRun: mailer.dryRun(), summaryTime: process.env.SUMMARY_TIME || "07:30",
  groups: GROUP_KEYS.map(k => ({ key: k, label: notifier.GROUPS[k].label })),
  limitedToDomains: (process.env.NOTIFY_ALLOWED_DOMAINS || "").split(",").map(s => s.trim()).filter(Boolean)
}));

app.get("/api/notify/recipients", manager, wrap(async (req, res) => {
  res.json((await Recipient.find().sort("name").lean()).map(publicRecipient));
}));

// PUT /api/notify/recipients with { recipients: [ { name, email, enabled, types, minSeverity, dailySummary } ] }. Replaces the whole list.
app.put("/api/notify/recipients", manager, wrap(async (req, res) => {
  const list = req.body && req.body.recipients;
  if (!Array.isArray(list) || list.length > 50) return res.status(400).json({ error: "Send a list of up to 50 people." });
  const allowed = (process.env.NOTIFY_ALLOWED_DOMAINS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  const clean = [];
  for (const r of list) {
    const email = String((r && r.email) || "").trim().toLowerCase();
    const name = String((r && r.name) || "").trim().slice(0, 100);
    if (!name) return res.status(400).json({ error: "Every person needs a name." });
    if (!EMAIL_RE.test(email) || email.length > 200) return res.status(400).json({ error: `"${email}" is not an email address.` });
    if (allowed.length && !allowed.includes(email.split("@")[1])) return res.status(400).json({ error: `${email} is not on an allowed domain (${allowed.join(", ")}).` });
    if (clean.some(c => c.email === email)) return res.status(400).json({ error: `${email} is listed twice.` });
    const types = Array.isArray(r.types) ? [...new Set(r.types)] : [];
    if (!types.every(t => GROUP_KEYS.includes(t))) return res.status(400).json({ error: "Unknown alert type." });
    clean.push({ name, email, enabled: r.enabled !== false, types, minSeverity: r.minSeverity === "bad" ? "bad" : "warn", dailySummary: r.dailySummary === true });
  }
  const before = await Recipient.find().lean();
  const wasOn = new Set(before.filter(b => b.enabled).map(b => b.email));
  await Recipient.deleteMany({});
  if (clean.length) await Recipient.insertMany(clean);
  await notifier.catchUp(clean.filter(c => c.enabled && !wasOn.has(c.email)).map(c => c.email));   // new people do not get a flood of old alerts
  audit.record(req, "notify.recipients_changed", { detail: `${clean.length} people. Now: ${clean.map(c => c.email).join(", ")}` });
  res.json({ ok: true, saved: clean.length });
}));

// POST /api/notify/test with { email }. Only addresses already on the list, so this can never be used to email strangers.
let lastTest = 0;
app.post("/api/notify/test", manager, wrap(async (req, res) => {
  const email = String((req.body && req.body.email) || "").trim().toLowerCase();
  const r = await Recipient.findOne({ email }).lean();
  if (!r) return res.status(400).json({ error: "Save that person first, then send the test." });
  if (!mailer.configured()) return res.status(400).json({ error: "Email is not set up on the server yet (SMTP_HOST and MAIL_FROM in backend/.env)." });
  if (Date.now() - lastTest < 10000) return res.status(429).json({ error: "Wait a few seconds between tests." });
  lastTest = Date.now();
  try {
    await notifier.sendTest(r);
  } catch (err) {
    audit.record(req, "notify.test_failed", { ok: false, detail: `${email}: ${err.message}` });
    return res.status(502).json({ error: "The email could not be sent: " + err.message });
  }
  audit.record(req, "notify.test_sent", { detail: email });
  res.json({ ok: true });
}));

/* ---------- Audit log (administrators) ---------- */
// GET /api/audit?limit=200&action=login&user=sam&ok=false
app.get("/api/audit", admin, wrap(async (req, res) => {
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
  const filter = {};
  if (req.query.action) filter.action = new RegExp("^" + String(req.query.action).replace(/[^a-z0-9_.]/gi, ""));
  if (req.query.user) filter.username = String(req.query.user).toLowerCase().slice(0, 100);
  if (req.query.ok === "false") filter.ok = false;
  const rows = await AuditLog.find(filter).sort({ at: -1 }).limit(limit).lean();
  res.json(rows.map(({ at, action, username, role, ok, ip, userAgent, detail }) => ({ at, action, username, role, ok, ip, userAgent, detail })));
}));

app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

/* ---------- The dashboard itself ---------- */
// One command runs everything. It serves the Angular build (run "npm run build:web" to make or update it).
const webRoot = path.join(__dirname, "..", "angular-app", "dist", "angular-app", "browser");
if (fs.existsSync(path.join(webRoot, "index.html"))) {
  console.log("Serving the dashboard from " + path.relative(path.join(__dirname, ".."), webRoot));
  app.use(express.static(webRoot));
} else {
  console.log('The dashboard has not been built yet. Run "npm run build:web" in the backend folder, then start again.');
  app.use((req, res) => res.status(503).type("text").send('The dashboard has not been built yet. Run "npm run build:web" in the backend folder.'));
}

app.use((err, req, res, next) => {
  void next;
  res.status(err.status || 500).json({ error: err.message });
});

/* ---------- Start: HTTPS when there is a certificate, plain HTTP otherwise ---------- */
function tlsOptions() {
  if (process.env.TLS === "off") return null;
  const cert = process.env.TLS_CERT || path.join(__dirname, "certs", "localhost.pem");
  const key = process.env.TLS_KEY || path.join(__dirname, "certs", "localhost-key.pem");
  if (!fs.existsSync(cert) || !fs.existsSync(key)) return null;
  return { cert: fs.readFileSync(cert), key: fs.readFileSync(key), minVersion: "TLSv1.2" };
}

function listen() {
  const tls = tlsOptions();
  if (!tls) {
    app.listen(PORT, HOST, () => console.log(`ExAhTech is running at http://localhost:${PORT}  (database connected, NOT encrypted: run "npm run make-cert" for HTTPS)`));
    return;
  }
  https.createServer(tls, app).listen(PORT, HOST, () => console.log(`ExAhTech is running at https://localhost:${PORT}  (database connected, HTTPS on)`));
  const redirectPort = process.env.HTTP_REDIRECT_PORT === undefined ? 3080 : Number(process.env.HTTP_REDIRECT_PORT);
  if (redirectPort) {
    // Anyone who types the plain http address is sent to the https one.
    http.createServer((req, res) => {
      const asked = String(req.headers.host || "").replace(/:\d+$/, "");
      const hostName = ["localhost", "127.0.0.1", "[::1]"].includes(asked) ? asked : "localhost";   // never trust the Host header for where to send people
      res.writeHead(301, { Location: `https://${hostName}:${PORT}${req.url}` });
      res.end();
    }).listen(redirectPort, HOST, () => console.log(`http://localhost:${redirectPort} redirects to https://localhost:${PORT}`));
  }
}

mongoose.connect(URI, { serverSelectionTimeoutMS: 5000 })
  .then(() => { listen(); notifier.start(); })
  .catch(err => {
    console.error("\nCould not connect to MongoDB at " + URI.replace(/\/\/[^@]*@/, "//***@") + "\n" + err.message);
    console.error("Is MongoDB running? Or fix MONGODB_URI in backend/.env.\n");
    process.exit(1);
  });
