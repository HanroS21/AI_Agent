// Two-step sign-in codes (TOTP, RFC 6238), as used by Google Authenticator, Microsoft Authenticator, Authy and 1Password.
const crypto = require("crypto");

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(buf) {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(text) {
  const clean = text.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    const i = ALPHABET.indexOf(ch);
    if (i < 0) throw new Error("Not a valid key.");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

const newSecret = () => base32Encode(crypto.randomBytes(20));   // 160 bits, the usual size

/** The code for one 30 second step. */
function codeForStep(secret, step, digits = 6) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 15;
  const binary = ((hmac[offset] & 127) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(binary % 10 ** digits).padStart(digits, "0");
}

const stepAt = (ms = Date.now(), period = 30) => Math.floor(ms / 1000 / period);

/**
 * Checks a code. A code from one step either side of now is accepted, in case the clocks differ a little.
 * Returns the step that matched (so it can be remembered and not used twice), or null.
 */
function verify(secret, code, { now = Date.now(), window = 1, lastStep = -1 } = {}) {
  const given = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(given)) return null;
  const current = stepAt(now);
  for (let s = current - window; s <= current + window; s++) {
    if (s <= lastStep) continue;                    // that step, or an earlier one, was already used
    const expected = codeForStep(secret, s);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given))) return s;
  }
  return null;
}

function otpauthUrl(secret, account, issuer = "ExAhTech") {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

module.exports = { newSecret, codeForStep, stepAt, verify, otpauthUrl, base32Encode, base32Decode };
