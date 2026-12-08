// Copies the sample data (angular-app/src/app/core/sample-data.ts) and backend/data/intervals.csv into MongoDB. Run: npm run seed
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { Dataset, Interval } = require("./models");
const { createData } = require("../angular-app/src/app/core/sample-data.ts");   // Node reads TypeScript that has only type labels

const NAMES = ["CLIENTS", "AGENTS", "AI_STATS", "ESCALATIONS", "ESC_REASONS", "QUEUES", "CHANNELS", "COMPLIANCE", "PEOPLE", "TRAINING_DUE",
  "SERVICE_USAGE", "SYSTEMS", "INCIDENTS", "DEPLOYMENTS", "UPGRADES", "EXODUS_MODELS", "EXODUS_TODAY", "EXODUS_ACCEPT", "DIALIQ", "CLI_POOLS",
  "AUTHENTICALL", "TEAMSCALLER", "LOCATIONS", "SHIFT_TEAMS"];

function readDatasets() {
  const data = createData({});
  return JSON.parse(JSON.stringify(Object.fromEntries(NAMES.map(n => [n, data[n]])))); // plain data only
}

function readIntervals() {
  const [head, ...lines] = fs.readFileSync(path.join(__dirname, "data", "intervals.csv"), "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  const cols = head.toLowerCase().split(",");
  const num = v => (v === undefined || v === "" ? null : Number(v));
  return lines.map((ln, slot) => {
    const c = ln.split(",");
    const get = k => c[cols.indexOf(k)];
    return { slot, time: get("time"), forecast: num(get("forecast")), required: num(get("required")), scheduled: num(get("scheduled")), actual: num(get("actual")), loggedIn: num(get("loggedin")) };
  });
}

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/exahtech", { serverSelectionTimeoutMS: 5000 });
  const data = readDatasets();
  for (const name of NAMES) await Dataset.findByIdAndUpdate(name, { data: data[name] }, { upsert: true });
  const rows = readIntervals();
  await Interval.deleteMany({});
  await Interval.insertMany(rows);
  console.log(`Saved ${NAMES.length} lists and ${rows.length} intervals.`);
  await mongoose.disconnect();
})().catch(err => { console.error("Seed failed: " + err.message); process.exit(1); });
