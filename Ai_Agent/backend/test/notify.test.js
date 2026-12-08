// Tests for email alerts. They use a throw-away database (exahtech_test_xxxx on the local MongoDB, deleted afterwards) and a fake mailbox,
// so nothing real is touched and nothing is sent. If MongoDB is not running the tests are skipped. Run: npm test
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const mongoose = require("mongoose");

process.env.SMTP_HOST = "fake.invalid";
process.env.MAIL_FROM = "Test <test@example.com>";
delete process.env.NOTIFY_DRY_RUN;
delete process.env.SUMMARY_TIME;

const BASE = process.env.TEST_MONGO || "mongodb://127.0.0.1:27017";
const DB = "exahtech_test_" + crypto.randomBytes(4).toString("hex");

const { createData } = require("../../angular-app/src/app/core/sample-data.ts");
const { Dataset, Interval, AlertState, Recipient, AlertSent } = require("../models");
const mailer = require("../mailer");
const engine = require("../alerts-engine");

const outbox = [];
let failing = false;
mailer.setTransport({ sendMail: async m => { if (failing) throw new Error("mailbox is down"); outbox.push(m); return {}; } });
const mailsTo = email => outbox.filter(m => m.to === email);

test("alert emails", async t => {
  try {
    await mongoose.connect(`${BASE}/${DB}`, { serverSelectionTimeoutMS: 2500 });
  } catch {
    return t.skip("MongoDB is not running");
  }
  t.after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

  // the same lists "npm run seed" saves
  const data = createData({});
  const NAMES = ["CLIENTS", "AGENTS", "AI_STATS", "ESCALATIONS", "ESC_REASONS", "QUEUES", "CHANNELS", "COMPLIANCE", "PEOPLE", "TRAINING_DUE", "SERVICE_USAGE", "SYSTEMS",
    "INCIDENTS", "DEPLOYMENTS", "UPGRADES", "EXODUS_MODELS", "EXODUS_TODAY", "EXODUS_ACCEPT", "DIALIQ", "CLI_POOLS", "AUTHENTICALL", "TEAMSCALLER", "LOCATIONS", "SHIFT_TEAMS"];
  for (const n of NAMES) await Dataset.create({ _id: n, data: JSON.parse(JSON.stringify(data[n])) });
  await Interval.insertMany(data.buildDay().map((r, slot) => ({ slot, ...r })));
  await Recipient.insertMany([
    { name: "Alice", email: "alice@example.com", types: Object.keys(engine.GROUPS), dailySummary: true },
    { name: "Bob", email: "bob@example.com", types: ["staffing"], dailySummary: false },
    { name: "Cara", email: "cara@example.com", types: ["incidents"], minSeverity: "bad" }
  ]);

  const setSystem = async (i, status) => {
    const doc = await Dataset.findById("SYSTEMS");
    doc.data[i].status = status;
    doc.markModified("data");
    await doc.save();
    return `Systems|${doc.data[i].name}`;
  };
  const t0 = Date.now();
  const at = min => new Date(t0 + min * 60000);

  await t.test("the first check only records what is already open", async () => {
    const r = await require("../notifier").tick(at(0));
    assert.match(r.skipped, /first check/);
    assert.strictEqual(outbox.length, 0);
    assert.ok(await AlertSent.countDocuments() > 0);
  });

  let key;
  await t.test("a new alert is sent once, to the people who chose that kind of alert", async () => {
    key = await setSystem(0, "down");
    await require("../notifier").tick(at(1));
    assert.strictEqual(mailsTo("alice@example.com").length, 1);
    assert.match(mailsTo("alice@example.com")[0].text, new RegExp(key.split("|")[1]));
    assert.strictEqual(mailsTo("cara@example.com").length, 1, "Cara chose incidents, and a system that is down is action needed");
    assert.strictEqual(mailsTo("bob@example.com").length, 0, "Bob only chose staffing");
    await require("../notifier").tick(at(2));
    await require("../notifier").tick(at(3));
    assert.strictEqual(mailsTo("alice@example.com").length, 1, "no repeat while it stays open");
  });

  await t.test("a restart does not send anything again", async () => {
    delete require.cache[require.resolve("../notifier")];
    const before = outbox.length;
    await require("../notifier").tick(at(4));
    assert.strictEqual(outbox.length, before);
  });

  await t.test("a snoozed alert stays quiet, and comes back when the snooze ends", async () => {
    await AlertState.create({ key, status: "snoozed", until: new Date(t0 + 3600e3) });
    const before = outbox.length;
    await require("../notifier").tick(at(5));
    assert.strictEqual(outbox.length, before, "snoozed: nothing sent");
    await AlertState.updateOne({ key }, { until: new Date(t0 - 1000) });
    await require("../notifier").tick(at(6));
    assert.strictEqual(mailsTo("alice@example.com").length, 2, "snooze over and still open: sent again");
  });

  await t.test("a handled alert is never sent", async () => {
    await AlertState.deleteOne({ key });
    const key2 = await setSystem(1, "down");
    await AlertState.create({ key: key2, status: "handled" });
    const before = outbox.length;
    await require("../notifier").tick(at(7));
    assert.ok(!outbox.slice(before).some(m => m.text.includes(key2.split("|")[1])), "handled alert was emailed");
  });

  await t.test("an email that fails is tried again later, not lost", async () => {
    const key3 = await setSystem(2, "down");
    failing = true;
    const before = mailsTo("alice@example.com").length;
    const r = await require("../notifier").tick(at(8));
    assert.ok(r.failed > 0);
    failing = false;
    await require("../notifier").tick(at(9));
    assert.strictEqual(mailsTo("alice@example.com").length, before, "still cooling down after the failure");
    await require("../notifier").tick(at(15));
    assert.strictEqual(mailsTo("alice@example.com").length, before + 1);
    assert.match(mailsTo("alice@example.com").at(-1).text, new RegExp(key3.split("|")[1]));
  });

  await t.test("an alert that went away and returned counts as new", async () => {
    await setSystem(0, "ok");
    await require("../notifier").tick(at(30));
    await require("../notifier").tick(at(30 + 90));                 // gone for longer than an hour
    assert.strictEqual(await AlertSent.countDocuments({ key }), 0);
    const before = mailsTo("alice@example.com").length;
    await setSystem(0, "down");
    await require("../notifier").tick(at(30 + 91));
    assert.strictEqual(mailsTo("alice@example.com").length, before + 1);
  });

  await t.test("the morning summary goes once a day, only to people who asked", async () => {
    const day = new Date("2031-03-10T05:35:00Z");                    // 07:35 in Johannesburg
    const before = outbox.length;
    await require("../notifier").tick(day);
    const got = outbox.slice(before).filter(m => /morning summary/.test(m.subject));
    assert.deepStrictEqual(got.map(m => m.to), ["alice@example.com"]);
    assert.match(got[0].text, /OPEN ALERTS/);
    assert.match(got[0].text, /EXPECTED STAFFING GAPS TODAY/);
    await require("../notifier").tick(new Date(day.getTime() + 5 * 60000));
    assert.strictEqual(outbox.filter(m => /morning summary/.test(m.subject)).length, 1, "not twice on the same day");
    await require("../notifier").tick(new Date("2031-03-10T13:00:00Z"));
    assert.strictEqual(outbox.filter(m => /morning summary/.test(m.subject)).length, 1, "and not in the afternoon");
  });

  await t.test("nothing is sent until the email account is set up", async () => {
    const host = process.env.SMTP_HOST;
    delete process.env.SMTP_HOST;
    const r = await require("../notifier").tick(at(500));
    process.env.SMTP_HOST = host;
    assert.match(r.skipped, /not set up/);
  });
});

test("alert rules", async t => {
  await t.test("keys match the dashboard's (area|who, plus |id when there is one)", () => {
    assert.strictEqual(engine.alertKey({ area: "Systems", who: "BTVoice" }), "Systems|BTVoice");
    assert.strictEqual(engine.alertKey({ area: "Escalation", who: "Lumo", id: "E-12" }), "Escalation|Lumo|E-12");
  });
  await t.test("the sample data gives the same kinds of alerts the dashboard shows", () => {
    const d = createData({});
    const alerts = engine.buildAlerts(d, engine.intervalsUntilNow(d, d.buildDay()));
    const areas = new Set(alerts.map(a => a.area));
    assert.ok(areas.has("Service level") && areas.has("Contract renewal"), [...areas].join(", "));   // Lumo is below target and renews soon in the sample data
    assert.ok(alerts.every(a => a.key && a.group && ["bad", "warn"].includes(a.sev)));
  });
  await t.test("staffing gaps are joined into runs", () => {
    const rows = [
      { time: "13:45", required: 5, scheduled: 5 }, { time: "14:00", required: 6, scheduled: 4 }, { time: "14:15", required: 7, scheduled: 4 },
      { time: "14:30", required: 5, scheduled: 5 }, { time: "14:45", required: 5, scheduled: 4 }
    ];
    assert.deepStrictEqual(engine.staffingGaps(rows), [{ from: "14:00", to: "14:30", short: 3 }, { from: "14:45", to: "15:00", short: 1 }]);
  });
});
