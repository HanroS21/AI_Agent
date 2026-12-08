// The audit log: who did what, when and from where. Passwords, codes and keys are never written to it.
const { AuditLog } = require("./models");

const clip = (value, n) => (value === undefined || value === null ? "" : String(value).slice(0, n));

/**
 * Writes one entry. It never makes the request fail: if the log cannot be written, the request carries on and the problem is printed.
 * `who` is the person's username (or the username that was typed, for a failed sign-in).
 */
function record(req, action, { who, role, ok = true, detail = "" } = {}) {
  const user = req && req.user;
  return AuditLog.create({
    action,
    username: clip(who ?? (user && user.username), 100),
    role: clip(role ?? (user && user.role), 20),
    ok,
    ip: clip(req ? req.ip : "local", 80),
    userAgent: clip(req && req.headers ? req.headers["user-agent"] : "", 200),
    detail: clip(detail, 400)
  }).catch(err => console.error("Could not write to the audit log: " + err.message));
}

module.exports = { record };
