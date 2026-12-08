// Sign-in for the dashboard: password checking, sessions in a cookie, roles, two-step codes and a limit on wrong guesses.
const crypto = require("crypto");
const { promisify } = require("util");
const { User, Session } = require("./models");
const { checkPassword } = require("./password-policy");

const scrypt = promisify(crypto.scrypt);
const COOKIE = "exahtech_session";
const IDLE_MS = 8 * 60 * 60 * 1000;        // signed out after 8 hours of doing nothing
const MAX_MS = 24 * 60 * 60 * 1000;        // and always after 24 hours

/* ---------- Passwords ---------- */
// scrypt is a slow, memory-hungry hash made for passwords. Every password gets its own random salt.
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString("base64")}$${key.toString("base64")}`;
}

async function verifyPassword(password, stored) {
  try {
    const [algo, N, r, p, salt, key] = stored.split("$");
    if (algo !== "scrypt") return false;
    const expected = Buffer.from(key, "base64");
    const actual = await scrypt(password, Buffer.from(salt, "base64"), expected.length, { N: +N, r: +r, p: +p });
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// Used when the username does not exist, so a wrong username takes as long to refuse as a wrong password.
const DUMMY_HASH = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(64).toString("base64");

const sha256 = text => crypto.createHash("sha256").update(text).digest("hex");

const checkPasswordRules = (password, who) => checkPassword(password, who);

/* ---------- Two-step sign-in ---------- */
// Roles that must use two-step sign-in. Set REQUIRE_2FA in .env, for example REQUIRE_2FA=admin,manager. Empty means it is optional.
const rolesRequiring2fa = () => (process.env.REQUIRE_2FA || "").split(",").map(r => r.trim()).filter(Boolean);
const needs2fa = user => rolesRequiring2fa().includes(user.role);

/** What a person must still do before they can use the dashboard. */
const restrictionsOf = user => ({
  changePassword: !!user.mustChangePassword,
  setupTwoStep: needs2fa(user) && !user.totpEnabled
});
const isRestricted = user => { const r = restrictionsOf(user); return r.changePassword || r.setupTwoStep; };

// One-time recovery codes, for when the phone is lost. Shown once; only hashes are kept.
function newRecoveryCodes(count = 8) {
  const plain = Array.from({ length: count }, () => {
    const raw = crypto.randomBytes(5).toString("hex");   // 10 characters
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
  return { plain, hashes: plain.map(c => sha256(c)) };
}
const normaliseRecovery = code => String(code || "").trim().toLowerCase().replace(/\s/g, "");

/* ---------- Cookies and sessions ---------- */
function readCookie(req, name) {
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function setSessionCookie(req, res, token, maxAgeMs) {
  // HttpOnly: page scripts cannot read it. SameSite=Strict: other websites cannot make the browser send it.
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: "strict", secure: req.secure, path: "/", maxAge: maxAgeMs });
}

async function startSession(req, res, user) {
  const token = crypto.randomBytes(32).toString("base64url");
  await Session.create({ tokenHash: sha256(token), userId: user._id, expiresAt: new Date(Date.now() + IDLE_MS) });
  setSessionCookie(req, res, token, MAX_MS);
  return sha256(token);
}

async function endSession(req, res) {
  const token = readCookie(req, COOKIE);
  if (token) await Session.deleteOne({ tokenHash: sha256(token) });
  res.clearCookie(COOKIE, { path: "/" });
}

/** Signs a person out everywhere, except (optionally) the browser they are using now. */
async function endOtherSessions(userId, keepTokenHash) {
  await Session.deleteMany({ userId, ...(keepTokenHash ? { tokenHash: { $ne: keepTokenHash } } : {}) });
}

// Finds who is signed in and puts them on req.user. It does not refuse anyone; requireLogin does that.
async function loadUser(req, res, next) {
  try {
    const token = readCookie(req, COOKIE);
    if (token) {
      const now = Date.now();
      const session = await Session.findOne({ tokenHash: sha256(token), expiresAt: { $gt: new Date(now) } });
      if (session && now - session.createdAt.getTime() < MAX_MS) {
        const user = await User.findById(session.userId);
        if (user && !user.disabled) {
          req.user = user;
          req.sessionHash = session.tokenHash;
          if (now - session.lastSeen.getTime() > 60 * 1000) {   // keep the session alive while the dashboard is being used
            session.lastSeen = new Date(now);
            session.expiresAt = new Date(now + IDLE_MS);
            await session.save();
          }
        }
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

const requireLogin = (req, res, next) => (req.user ? next() : res.status(401).json({ error: "Please sign in." }));

// Data and settings are only for people who have finished setting up: new password chosen, and two-step sign-in where it is required.
function requireReady(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Please sign in." });
  if (isRestricted(req.user)) return res.status(403).json({ error: "Finish setting up your account first.", restrictions: restrictionsOf(req.user) });
  next();
}

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: "Please sign in." });
  if (isRestricted(req.user)) return res.status(403).json({ error: "Finish setting up your account first.", restrictions: restrictionsOf(req.user) });
  return roles.includes(req.user.role) ? next() : res.status(403).json({ error: "Your role cannot do that." });
};

// A page on another website cannot add this header, so it protects changes even if a cookie were ever sent.
function requireSameSiteHeader(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (req.headers["x-requested-with"] === "exahtech") return next();
  res.status(403).json({ error: "Blocked request." });
}

/* ---------- Limit on wrong guesses ---------- */
// Two limits: 5 wrong tries for one username from one address, and 20 wrong tries from one address whatever the username.
const attempts = new Map(); // "ip|username" or "ip" -> times of recent failures
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;
const MAX_FAILS_PER_ADDRESS = 20;

function failedRecently(key) {
  const list = (attempts.get(key) || []).filter(t => Date.now() - t < WINDOW_MS);
  if (list.length) attempts.set(key, list); else attempts.delete(key);
  return list;
}
const userKey = (ip, username) => `${ip}|${username}`;
const isLocked = (ip, username) => failedRecently(userKey(ip, username)).length >= MAX_FAILS || failedRecently(ip).length >= MAX_FAILS_PER_ADDRESS;
function recordFail(ip, username) {
  for (const key of [userKey(ip, username), ip]) attempts.set(key, [...failedRecently(key), Date.now()]);
}
const clearFails = (ip, username) => attempts.delete(userKey(ip, username));
function minutesLeft(ip, username) {
  const oldest = Math.min(...[failedRecently(userKey(ip, username))[0], failedRecently(ip)[0]].filter(Boolean));
  return Math.max(1, Math.ceil((WINDOW_MS - (Date.now() - oldest)) / 60000));
}
// Forget old entries now and then, so a flood of made-up usernames cannot fill the memory.
setInterval(() => { for (const key of [...attempts.keys()]) failedRecently(key); }, 5 * 60 * 1000).unref();

const publicUser = u => ({ username: u.username, displayName: u.displayName, role: u.role, twoStep: !!u.totpEnabled, twoStepRequired: needs2fa(u) });

module.exports = {
  hashPassword, verifyPassword, DUMMY_HASH, checkPasswordRules, sha256,
  needs2fa, restrictionsOf, isRestricted, newRecoveryCodes, normaliseRecovery, rolesRequiring2fa,
  startSession, endSession, endOtherSessions, loadUser, requireLogin, requireReady, requireRole, requireSameSiteHeader,
  isLocked, recordFail, clearFails, minutesLeft, publicUser, COOKIE
};
