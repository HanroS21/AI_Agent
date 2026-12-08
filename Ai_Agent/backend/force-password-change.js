// Makes people choose a new password the next time they sign in. Run: npm run force-password-change            (everyone)
//                                                              or: npm run force-password-change -- sam        (one person)
// Anyone signed in is signed out, so the change takes effect straight away.
require("dotenv").config();
const mongoose = require("mongoose");
const { User, Session } = require("./models");
const audit = require("./audit");

const only = (process.argv[2] || "").toLowerCase();

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/exahtech", { serverSelectionTimeoutMS: 5000 });
  const users = await User.find(only ? { username: only } : {});
  if (!users.length) { console.error(only ? `There is no account called ${only}.` : "There are no accounts."); process.exit(1); }
  for (const u of users) {
    u.mustChangePassword = true;
    await u.save();
    await Session.deleteMany({ userId: u._id });
    await audit.record(null, "password.change_required", { who: "cli", detail: u.username });
  }
  console.log(`${users.map(u => u.username).join(", ")} must choose a new password at the next sign-in.`);
  await mongoose.disconnect();
})().catch(err => { console.error(err.message); process.exit(1); });
