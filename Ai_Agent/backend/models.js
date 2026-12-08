const mongoose = require("mongoose");

// One document per list from the sample data (angular-app/src/app/core/sample-data.ts), for example { _id: "CLIENTS", data: [ ... ] }.
const Dataset = mongoose.model("Dataset", new mongoose.Schema(
  { _id: String, data: mongoose.Schema.Types.Mixed },
  { versionKey: false, timestamps: true }
));

// One document per 15-minute interval on the Intervals page.
const Interval = mongoose.model("Interval", new mongoose.Schema({
  slot: { type: Number, required: true, unique: true },            // 0 = first interval of the day, keeps the order
  time: { type: String, required: true, match: /^\d{2}:\d{2}$/ },  // "08:15"
  forecast: { type: Number, required: true },
  required: { type: Number, required: true },
  scheduled: { type: Number, required: true },
  actual: { type: Number, default: null },
  loggedIn: { type: Number, default: null }
}, { versionKey: false }));

// People who can sign in. Only a salted hash of the password is stored, never the password.
const User = mongoose.model("User", new mongoose.Schema({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  displayName: { type: String, required: true },
  role: { type: String, enum: ["admin", "manager", "viewer"], required: true },
  passwordHash: { type: String, required: true },
  disabled: { type: Boolean, default: false },
  lastLoginAt: Date,
  mustChangePassword: { type: Boolean, default: false },      // a first or reset password must be replaced before anything else
  passwordChangedAt: Date,
  totpSecretEnc: String,                                      // the two-step key, encrypted with DATA_KEY
  totpEnabled: { type: Boolean, default: false },
  totpLastStep: { type: Number, default: -1 },                // the last code step used, so a code works only once
  recoveryHashes: [String]                                    // hashes of the one-time recovery codes
}, { versionKey: false, timestamps: true }));

// One document per signed-in browser. The browser holds a random token; only its hash is kept here.
const sessionSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  createdAt: { type: Date, default: Date.now },
  lastSeen: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true }
}, { versionKey: false });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB removes expired sessions by itself
const Session = mongoose.model("Session", sessionSchema);

// Alerts that someone has snoozed or marked as handled, shared by everybody.
const AlertState = mongoose.model("AlertState", new mongoose.Schema({
  key: { type: String, required: true, unique: true },       // "Service level|Lumo Insurance"
  status: { type: String, enum: ["snoozed", "handled"], required: true },
  until: Date,                                               // for snoozed alerts
  area: String,
  who: String,
  byName: String,
  at: { type: Date, default: Date.now }
}, { versionKey: false }));

// Who did what, when and from where. Old entries are removed after 180 days.
const auditSchema = new mongoose.Schema({
  at: { type: Date, default: Date.now },
  action: { type: String, required: true, index: true },
  username: String,
  role: String,
  ok: { type: Boolean, default: true },
  ip: String,
  userAgent: String,
  detail: String
}, { versionKey: false });
auditSchema.index({ at: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });
const AuditLog = mongoose.model("AuditLog", auditSchema);

// Who gets emailed, and which alerts they want.
const Recipient = mongoose.model("Recipient", new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 200 },
  enabled: { type: Boolean, default: true },
  types: [String],                                            // alert groups: staffing, contracts, service, incidents, ai
  minSeverity: { type: String, enum: ["warn", "bad"], default: "warn" },   // "bad" = only action-needed alerts
  dailySummary: { type: Boolean, default: false }
}, { versionKey: false, timestamps: true }));

// An alert that has been emailed. Kept so a restart, or the next minute's check, never sends the same alert twice.
const AlertSent = mongoose.model("AlertSent", new mongoose.Schema({
  key: { type: String, required: true, unique: true },       // the same key as AlertState
  sentTo: [String],                                           // email addresses that already have it
  firstSeenAt: { type: Date, default: Date.now },
  lastSeenAt: { type: Date, default: Date.now }               // when the check last found this alert; a long gap means it went away
}, { versionKey: false }));

// Bookkeeping for the notifier: the first run (so nobody gets a flood) and the morning summary.
const NotifyState = mongoose.model("NotifyState", new mongoose.Schema({
  _id: String,
  baselinedAt: Date,
  summaryDate: String,                                        // YYYY-MM-DD (Johannesburg) of the last morning summary
  summarySentTo: [String]
}, { versionKey: false }));

module.exports = { Dataset, Interval, User, Session, AlertState, AuditLog, Recipient, AlertSent, NotifyState };
