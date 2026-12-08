// Secret keys the server needs. Each one lives in backend/.env. If one is missing it is made up and saved there, and never printed.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ENV_FILE = path.join(__dirname, ".env");

function ensureKey(name, bytes = 32) {
  if (process.env[name]) return process.env[name];
  const value = crypto.randomBytes(bytes).toString("base64url");
  const old = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, "utf8") : "";
  fs.writeFileSync(ENV_FILE, old + (old === "" || old.endsWith("\n") ? "" : "\n") + `${name}=${value}\n`);
  process.env[name] = value;
  return value;
}

/** Encrypts short secrets (such as a two-step key) before they go in the database. AES-256-GCM, so tampering is detected. */
function box() {
  const key = crypto.createHash("sha256").update(ensureKey("DATA_KEY")).digest();
  return {
    seal(text) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
      const enc = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
      return [iv, cipher.getAuthTag(), enc].map(b => b.toString("base64")).join(".");
    },
    open(sealed) {
      const [iv, tag, enc] = sealed.split(".").map(s => Buffer.from(s, "base64"));
      const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
    }
  };
}

/** A signed, short-lived note, used between the password step and the code step of signing in. */
function signer() {
  const key = crypto.createHash("sha256").update("sign:" + ensureKey("DATA_KEY")).digest();
  return {
    sign(payload, ttlMs) {
      const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + ttlMs })).toString("base64url");
      return `${body}.${crypto.createHmac("sha256", key).update(body).digest("base64url")}`;
    },
    read(token) {
      try {
        const [body, sig] = String(token).split(".");
        const expected = crypto.createHmac("sha256", key).update(body).digest();
        const given = Buffer.from(sig, "base64url");
        if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
        const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
        return payload.exp > Date.now() ? payload : null;
      } catch {
        return null;
      }
    }
  };
}

module.exports = { ensureKey, box, signer };
