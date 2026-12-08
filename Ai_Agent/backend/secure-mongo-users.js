// Step 1 of putting a password on MongoDB. Run: npm run mongo:users   (while MongoDB still lets this computer in without one)
// Makes two database accounts with made-up passwords, saved in backend/.env and never printed:
//   exahtech_app   can read and write the exahtech database only. The dashboard uses this one.
//   exahtech_root  can manage everything. Use it for Compass and for maintenance.
// It then points MONGODB_URI in .env at the app account. Step 2 turns the password requirement on: see enable-mongo-auth.ps1.
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const mongoose = require("mongoose");

const ENV_FILE = path.join(__dirname, ".env");
const DB = "exahtech";
const newPassword = () => crypto.randomBytes(24).toString("base64url");   // letters, digits, - and _ only, so it is safe inside a connection string

function setEnv(lines) {
  let text = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, "utf8") : "";
  for (const [name, value] of Object.entries(lines)) {
    const re = new RegExp(`^${name}=.*$`, "m");
    text = re.test(text) ? text.replace(re, `${name}=${value}`) : text + (text === "" || text.endsWith("\n") ? "" : "\n") + `${name}=${value}\n`;
  }
  fs.writeFileSync(ENV_FILE, text);
}

async function ensureUser(client, dbName, user, pwd, roles) {
  const db = client.db(dbName);
  const found = await db.command({ usersInfo: user });
  if (found.users.length) { console.log(`${user}: already exists in ${dbName}, left as it is.`); return false; }
  await db.command({ createUser: user, pwd, roles });
  console.log(`${user}: created.`);
  return true;
}

(async () => {
  const noPassword = "mongodb://127.0.0.1:27017/" + DB;
  const current = process.env.MONGODB_URI || noPassword;
  if (/\/\/[^@/]+@/.test(current)) throw new Error("MONGODB_URI already has a username and password. The accounts were probably made already.");
  await mongoose.connect(noPassword, { serverSelectionTimeoutMS: 5000 });
  const client = mongoose.connection.getClient();
  const root = newPassword(), app = newPassword();
  const madeRoot = await ensureUser(client, "admin", "exahtech_root", root, [{ role: "root", db: "admin" }]);
  const madeApp = await ensureUser(client, DB, "exahtech_app", app, [{ role: "readWrite", db: DB }]);
  if (!madeRoot || !madeApp) throw new Error("One of the accounts already exists, so no new passwords were saved. Remove it first, or set the passwords by hand in .env.");
  setEnv({
    MONGO_ROOT_USERNAME: "exahtech_root",
    MONGO_ROOT_PASSWORD: root,
    MONGODB_URI: `mongodb://exahtech_app:${app}@127.0.0.1:27017/${DB}?authSource=${DB}`
  });
  console.log("Saved the passwords in backend/.env (MONGO_ROOT_PASSWORD, and inside MONGODB_URI for the app account).");
  console.log("Next: run enable-mongo-auth.ps1 as administrator to turn the password requirement on, then restart the dashboard.");
  await mongoose.disconnect();
})().catch(err => { console.error(err.message); process.exit(1); });
