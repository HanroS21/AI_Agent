// Makes a certificate so the dashboard can run over HTTPS on this computer. Run: npm run make-cert
// The certificate is "self-signed": it encrypts the connection, but browsers show a warning until you trust it
// (instructions are printed below). For a real server, use a proper certificate instead: see the Caddyfile in this folder.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

// OpenSSL is usually on the PATH. Git for Windows keeps its own copy, which is used if the PATH has none.
const CANDIDATES = ["openssl", "C:\\Program Files\\Git\\usr\\bin\\openssl.exe", "C:\\Program Files (x86)\\Git\\usr\\bin\\openssl.exe", "/usr/bin/openssl", "/opt/homebrew/bin/openssl"];
function findOpenssl() {
  for (const c of CANDIDATES) {
    try { execFileSync(c, ["version"], { stdio: "pipe" }); return c; } catch { /* try the next one */ }
  }
  return null;
}

const dir = path.join(__dirname, "certs");
const cert = path.join(dir, "localhost.pem");
const key = path.join(dir, "localhost-key.pem");

if (fs.existsSync(cert) && !process.argv.includes("--force")) {
  console.log("There is already a certificate in backend/certs. Run again with --force to make a new one.");
  process.exit(0);
}
fs.mkdirSync(dir, { recursive: true });

const openssl = findOpenssl();
if (!openssl) {
  console.error("Could not find OpenSSL. It comes with Git for Windows (https://git-scm.com). Install it and run this again.");
  process.exit(1);
}
try {
  execFileSync(openssl, [
    "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-sha256", "-days", "397",
    "-keyout", key, "-out", cert,
    "-subj", "/CN=localhost/O=ExAhTech dashboard (local)",
    "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1",
    "-addext", "keyUsage=digitalSignature,keyEncipherment",
    "-addext", "extendedKeyUsage=serverAuth"
  ], { stdio: "pipe" });
} catch (err) {
  console.error("Could not make the certificate. " + (err.stderr ? String(err.stderr).slice(0, 300) : err.message));
  process.exit(1);
}
try { fs.chmodSync(key, 0o600); } catch { /* not supported on every system */ }

console.log("Made backend/certs/localhost.pem and localhost-key.pem (valid for about 13 months). The key never leaves this computer.");
console.log("\nStart the dashboard with npm start, then open https://localhost:3000");
console.log("\nYour browser will warn that the certificate is not trusted, because you made it yourself. To trust it on this computer (Windows), run:");
console.log('  certutil -user -addstore Root "' + cert + '"');
console.log("To undo that later, remove it from Certificates (Current User) > Trusted Root Certification Authorities.");
