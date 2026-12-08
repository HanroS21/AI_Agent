// Adds a person, or changes someone's password or role. Run: npm run create-user -- <username> <admin|manager|viewer> "Display name"
// The password is typed when asked, so it never appears in your command history.
require("dotenv").config();
const readline = require("readline");
const mongoose = require("mongoose");
const { User, Session } = require("./models");
const { hashPassword, checkPasswordRules, endOtherSessions } = require("./auth");
const audit = require("./audit");

const [username, role, ...nameParts] = process.argv.slice(2);
if (!username || !["admin", "manager", "viewer"].includes(role)) {
  console.error('Use: npm run create-user -- <username> <admin|manager|viewer> "Display name"');
  process.exit(1);
}

function askHidden(question) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.includes(question)) rl.output.write(s); else if (s.includes("\n") || s.includes("\r")) rl.output.write("\n"); };
    rl.question(question, answer => { rl.close(); resolve(answer); });
  });
}

(async () => {
  const password = await askHidden("Password (at least 10 characters): ");
  const problem = checkPasswordRules(password, { username, displayName: nameParts.join(" ") });
  if (problem) { console.error(problem); process.exit(1); }
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/exahtech", { serverSelectionTimeoutMS: 5000 });
  const existing = await User.findOne({ username: username.toLowerCase() });
  // The password typed here is only to get the person in. They must choose their own the first time they sign in.
  const fields = { role, passwordHash: await hashPassword(password), disabled: false, mustChangePassword: true };
  if (existing) {
    await User.updateOne({ _id: existing._id }, { ...fields, ...(nameParts.length ? { displayName: nameParts.join(" ") } : {}) });
    await Session.deleteMany({ userId: existing._id });   // anyone signed in as them is signed out
    await audit.record(null, "user.updated", { who: "cli", detail: `${username} (${role}): password reset` });
    console.log(`Updated ${username}. They are signed out everywhere.`);
  } else {
    await User.create({ username, displayName: nameParts.join(" ") || username, ...fields });
    await audit.record(null, "user.created", { who: "cli", detail: `${username} (${role})` });
    console.log(`Created ${username}.`);
  }
  await mongoose.disconnect();
})().catch(err => { console.error(err.message); process.exit(1); });
