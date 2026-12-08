// Sends email. The sending account lives in backend/.env, never in the code:
//   SMTP_HOST, SMTP_PORT (587), SMTP_SECURE=1 (for port 465), SMTP_USER, SMTP_PASS, MAIL_FROM ("ExAhTech Alerts <alerts@yourcompany.com>")
// NOTIFY_DRY_RUN=1 prints the emails to the console instead of sending them (handy before the mailbox is ready).
const nodemailer = require("nodemailer");

let transport = null;   // made the first time it is needed; tests put a fake one here

function dryRun() { return process.env.NOTIFY_DRY_RUN === "1"; }
function configured() { return dryRun() || Boolean(process.env.SMTP_HOST && process.env.MAIL_FROM); }
function from() { return process.env.MAIL_FROM || "ExAhTech Alerts <alerts@localhost>"; }

function getTransport() {
  if (transport) return transport;
  if (dryRun()) {
    transport = { sendMail: async m => { console.log(`[email, dry run] to ${m.to} | ${m.subject}\n${m.text}\n`); return { dryRun: true }; } };
  } else {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === "1",
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || "" } : undefined,
      connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000
    });
  }
  return transport;
}

/** Sends one email. Throws if it could not be sent. */
async function send({ to, subject, text, html }) {
  if (!configured()) throw new Error("Email is not set up. Add SMTP_HOST and MAIL_FROM to backend/.env.");
  return getTransport().sendMail({ from: from(), to, subject, text, html });
}

function setTransport(t) { transport = t; }

module.exports = { send, configured, dryRun, from, setTransport };
