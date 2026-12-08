// Makes an encrypted backup of the database. Run: npm run backup
// The file goes in backend/backups/ and can only be opened with the passphrase in backend/.env (BACKUP_PASSPHRASE).
// KEEP A COPY OF THAT PASSPHRASE SOMEWHERE ELSE (a password manager). Without it a backup cannot be restored.
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { Dataset, Interval, User, AlertState, AuditLog } = require("./models");
const { encryptBackup } = require("./backup-lib");
const keys = require("./keys");
const audit = require("./audit");

const DIR = path.join(__dirname, "backups");
const KEEP = Number(process.env.BACKUP_KEEP) || 14;
// Sessions are left out on purpose: they are temporary, and restoring them would sign people back in.
const COLLECTIONS = { datasets: Dataset, intervals: Interval, users: User, alertstates: AlertState, auditlogs: AuditLog };

(async () => {
  const hadKey = !!process.env.BACKUP_PASSPHRASE;
  const passphrase = keys.ensureKey("BACKUP_PASSPHRASE", 24);
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/exahtech", { serverSelectionTimeoutMS: 5000 });
  const { EJSON } = mongoose.mongo.BSON;
  const data = { format: 1, createdAt: new Date().toISOString(), collections: {} };
  const counts = [];
  for (const [name, model] of Object.entries(COLLECTIONS)) {
    const docs = await model.find().lean();
    data.collections[name] = JSON.parse(EJSON.stringify(docs, { relaxed: false }));
    counts.push(`${name}: ${docs.length}`);
  }
  fs.mkdirSync(DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
  const file = path.join(DIR, `exahtech-${stamp}.exbak`);
  fs.writeFileSync(file, encryptBackup(JSON.stringify(data), passphrase));
  // keep only the newest backups
  const all = fs.readdirSync(DIR).filter(f => f.endsWith(".exbak")).sort();
  all.slice(0, Math.max(0, all.length - KEEP)).forEach(f => fs.unlinkSync(path.join(DIR, f)));
  await audit.record(null, "backup.created", { who: "cli", detail: path.basename(file) });
  console.log(`Saved ${path.relative(__dirname, file)} (${(fs.statSync(file).size / 1024).toFixed(1)} KB). ${counts.join(", ")}.`);
  if (!hadKey) console.log("A new backup passphrase was made and saved in backend/.env as BACKUP_PASSPHRASE. Copy it somewhere safe: without it a backup cannot be restored.");
  await mongoose.disconnect();
})().catch(err => { console.error("Backup failed: " + err.message); process.exit(1); });
