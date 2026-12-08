// Puts an encrypted backup back into the database. Run: npm run restore -- backups/<file>.exbak [--yes]
// Without --yes it only checks the file and shows what is inside. With --yes it REPLACES the lists, intervals, accounts,
// alert states and audit log with the ones in the backup.
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { Dataset, Interval, User, AlertState, AuditLog } = require("./models");
const { decryptBackup } = require("./backup-lib");
const audit = require("./audit");

const COLLECTIONS = { datasets: Dataset, intervals: Interval, users: User, alertstates: AlertState, auditlogs: AuditLog };
const file = process.argv[2];
const yes = process.argv.includes("--yes");
if (!file) { console.error("Use: npm run restore -- backups/<file>.exbak [--yes]"); process.exit(1); }

(async () => {
  if (!process.env.BACKUP_PASSPHRASE) throw new Error("There is no BACKUP_PASSPHRASE in backend/.env. Put the passphrase that was used for the backup there.");
  const data = JSON.parse(decryptBackup(fs.readFileSync(path.resolve(file)), process.env.BACKUP_PASSPHRASE));
  if (data.format !== 1) throw new Error("This backup is from a different version.");
  console.log(`Backup made ${data.createdAt}:`);
  for (const [name, docs] of Object.entries(data.collections)) console.log(`  ${name}: ${docs.length}`);
  if (!yes) { console.log("\nThe file is fine. Add --yes to restore it. This replaces what is in the database now."); return; }

  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/exahtech", { serverSelectionTimeoutMS: 5000 });
  const { EJSON } = mongoose.mongo.BSON;
  for (const [name, model] of Object.entries(COLLECTIONS)) {
    const docs = EJSON.parse(JSON.stringify(data.collections[name] || []));
    await model.deleteMany({});
    if (docs.length) await model.collection.insertMany(docs);
  }
  await audit.record(null, "backup.restored", { who: "cli", detail: path.basename(file) });
  console.log("\nRestored. People who were signed in will need to sign in again.");
  await mongoose.disconnect();
})().catch(err => { console.error(err.message); process.exit(1); });
