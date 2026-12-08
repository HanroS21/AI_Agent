// Encrypting and decrypting backup files. A backup is gzip-compressed JSON, then encrypted with AES-256-GCM.
// The key comes from a passphrase (BACKUP_PASSPHRASE in .env) through scrypt, with a new random salt for every file.
// GCM also detects any change to the file, so a damaged or tampered backup is refused instead of restored.
const crypto = require("crypto");
const zlib = require("zlib");

const MAGIC = Buffer.from("EXBK1");

const keyFrom = (passphrase, salt) => crypto.scryptSync(passphrase, salt, 32, { N: 16384, r: 8, p: 1 });

function encryptBackup(plain, passphrase) {
  if (!passphrase || passphrase.length < 12) throw new Error("The backup passphrase must be at least 12 characters.");
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keyFrom(passphrase, salt), iv);
  const enc = Buffer.concat([cipher.update(zlib.gzipSync(Buffer.from(plain, "utf8"))), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), enc]);
}

function decryptBackup(file, passphrase) {
  if (file.length < MAGIC.length + 44 || !file.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("This is not an ExAhTech backup file.");
  let o = MAGIC.length;
  const salt = file.subarray(o, o += 16), iv = file.subarray(o, o += 12), tag = file.subarray(o, o += 16), enc = file.subarray(o);
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", keyFrom(passphrase, salt), iv);
    decipher.setAuthTag(tag);
    return zlib.gunzipSync(Buffer.concat([decipher.update(enc), decipher.final()])).toString("utf8");
  } catch {
    throw new Error("Could not open the backup. The passphrase is wrong, or the file is damaged or has been changed.");
  }
}

module.exports = { encryptBackup, decryptBackup };
