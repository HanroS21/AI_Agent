// Creates the first sign-in accounts: one admin, one manager and one viewer. Run: npm run seed:users
// Usernames and passwords come from backend/.env (ADMIN_USERNAME, ADMIN_PASSWORD, MANAGER_..., VIEWER_...).
// A password that is not in .env is made up here and saved to .env, so it is never printed. Accounts that already exist are left alone.
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const mongoose = require("mongoose");
const { User } = require("./models");
const { hashPassword } = require("./auth");
const audit = require("./audit");

const ENV_FILE = path.join(__dirname, ".env");
const ACCOUNTS = [
  { role: "admin", defaultName: "admin", display: "Administrator" },
  { role: "manager", defaultName: "manager", display: "Operations manager" },
  { role: "viewer", defaultName: "viewer", display: "Viewer" }
];

function remember(lines) {
  const old = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, "utf8") : "";
  fs.writeFileSync(ENV_FILE, old + (old.endsWith("\n") || !old ? "" : "\n") + lines.join("\n") + "\n");
}

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/exahtech", { serverSelectionTimeoutMS: 5000 });
  const created = [];
  const toSave = [];
  for (const a of ACCOUNTS) {
    const prefix = a.role.toUpperCase();
    const username = (process.env[`${prefix}_USERNAME`] || a.defaultName).toLowerCase();
    if (await User.findOne({ username })) { console.log(`${username}: already exists, left as it is.`); continue; }
    let password = process.env[`${prefix}_PASSWORD`];
    if (!password) {
      password = crypto.randomBytes(12).toString("base64url");   // 16 characters
      toSave.push(`${prefix}_USERNAME=${username}`, `${prefix}_PASSWORD=${password}`);
    }
    // mustChangePassword: the first password is only to get in once. The person is asked to choose their own straight away.
    await User.create({ username, displayName: a.display, role: a.role, passwordHash: await hashPassword(password), mustChangePassword: true });
    await audit.record(null, "user.created", { who: "cli", detail: `${username} (${a.role})` });
    created.push(`${username} (${a.role})`);
  }
  if (toSave.length) remember(["", "# Sign-in accounts made by npm run seed:users. Change a password with: npm run create-user", ...toSave]);
  console.log(created.length ? `Created: ${created.join(", ")}.${toSave.length ? " The passwords are saved in backend/.env." : ""}` : "No new accounts were needed.");
  await mongoose.disconnect();
})().catch(err => { console.error("Could not create the accounts: " + err.message); process.exit(1); });
