// Turns off two-step sign-in for someone who has lost their phone and their recovery codes. Run: npm run reset-2fa -- <username>
// They sign in with their password and can set it up again from Account. Anyone signed in as them is signed out.
require("dotenv").config();
const mongoose = require("mongoose");
const { User, Session } = require("./models");
const audit = require("./audit");

const username = (process.argv[2] || "").toLowerCase();
if (!username) { console.error("Use: npm run reset-2fa -- <username>"); process.exit(1); }

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/exahtech", { serverSelectionTimeoutMS: 5000 });
  const user = await User.findOne({ username });
  if (!user) { console.error(`There is no account called ${username}.`); process.exit(1); }
  user.totpEnabled = false;
  user.totpSecretEnc = undefined;
  user.recoveryHashes = [];
  user.totpLastStep = -1;
  await user.save();
  await Session.deleteMany({ userId: user._id });
  await audit.record(null, "2fa.reset", { who: "cli", detail: username });
  console.log(`Two-step sign-in is off for ${username}. They are signed out everywhere.`);
  await mongoose.disconnect();
})().catch(err => { console.error(err.message); process.exit(1); });
