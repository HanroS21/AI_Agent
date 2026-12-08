// Tests for the security pieces that do not need a database. Run: npm test
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");

process.env.DATA_KEY = crypto.randomBytes(32).toString("base64url");   // a throw-away key for the tests, so .env is never touched
const { checkPassword } = require("../password-policy");
const totp = require("../totp");
const keys = require("../keys");
const auth = require("../auth");

test("password rules", async t => {
  const bad = pw => checkPassword(pw, { username: "sam", displayName: "Sam Dlamini" });
  await t.test("too short", () => assert.match(bad("Short1!"), /at least 12/));
  await t.test("common passwords, even with digits or symbols on the end", () => {
    assert.match(bad("password1234"), /too common/);
    assert.match(bad("Password123!"), /too common/);
    assert.match(bad("letmein12345"), /too common/);
  });
  await t.test("runs of keys", () => assert.match(bad("my-qwertyuiop-9X"), /in a row/));
  await t.test("the same character over and over", () => assert.match(bad("aaaaaaaaaaaaaaaa"), /different characters/));
  await t.test("the username or name inside the password", () => {
    assert.match(bad("Xx-sam-Xx-7391-ok"), /username/);
    assert.match(bad("Dlamini-7391-blue-ok"), /name/);
  });
  await t.test("the company name", () => assert.match(bad("ilove-ExAhTech-7391"), /company name/));
  await t.test("a good password passes", () => {
    assert.strictEqual(bad("Tangerine-Violin-Harbour-52"), null);
    assert.strictEqual(bad("correct horse battery staple"), null);
  });
});

test("two-step codes follow RFC 6238", async t => {
  // The test secret from the RFC is the ASCII text 12345678901234567890
  const secret = totp.base32Encode(Buffer.from("12345678901234567890"));
  await t.test("base32 round trip", () => assert.strictEqual(totp.base32Decode(secret).toString(), "12345678901234567890"));
  await t.test("known codes (6 digits of the RFC's 8 digit values)", () => {
    assert.strictEqual(totp.codeForStep(secret, 1, 8), "94287082");          // time 59
    assert.strictEqual(totp.codeForStep(secret, 37037036, 8), "07081804");   // time 1111111080
    assert.strictEqual(totp.codeForStep(secret, 1, 6), "287082");
  });
  await t.test("accepts the current code and one step either side", () => {
    const now = 1_700_000_000_000;
    const step = totp.stepAt(now);
    assert.strictEqual(totp.verify(secret, totp.codeForStep(secret, step), { now }), step);
    assert.strictEqual(totp.verify(secret, totp.codeForStep(secret, step - 1), { now }), step - 1);
    assert.strictEqual(totp.verify(secret, totp.codeForStep(secret, step + 1), { now }), step + 1);
  });
  await t.test("refuses an old code, a wrong code and a code that is not six digits", () => {
    const now = 1_700_000_000_000;
    const step = totp.stepAt(now);
    assert.strictEqual(totp.verify(secret, totp.codeForStep(secret, step - 3), { now }), null);
    assert.strictEqual(totp.verify(secret, "000000", { now }) === null || totp.codeForStep(secret, step) === "000000", true);
    assert.strictEqual(totp.verify(secret, "12345", { now }), null);
    assert.strictEqual(totp.verify(secret, "abcdef", { now }), null);
    assert.strictEqual(totp.verify(secret, "", { now }), null);
  });
  await t.test("a code works only once", () => {
    const now = 1_700_000_000_000;
    const step = totp.stepAt(now);
    const code = totp.codeForStep(secret, step);
    assert.strictEqual(totp.verify(secret, code, { now }), step);
    assert.strictEqual(totp.verify(secret, code, { now, lastStep: step }), null);   // already used
  });
  await t.test("new secrets are 160 bits and different every time", () => {
    const a = totp.newSecret(), b = totp.newSecret();
    assert.notStrictEqual(a, b);
    assert.strictEqual(totp.base32Decode(a).length, 20);
  });
  await t.test("the link for an authenticator app", () => {
    const url = totp.otpauthUrl("ABCDEFGH", "sam");
    assert.match(url, /^otpauth:\/\/totp\/ExAhTech%3Asam\?secret=ABCDEFGH&issuer=ExAhTech/);
  });
});

test("secrets stored in the database are encrypted and tamper-proof", async t => {
  const box = keys.box();
  await t.test("round trip, and the stored text does not contain the secret", () => {
    const sealed = box.seal("JBSWY3DPEHPK3PXP");
    assert.doesNotMatch(sealed, /JBSWY3DPEHPK3PXP/);
    assert.strictEqual(box.open(sealed), "JBSWY3DPEHPK3PXP");
  });
  await t.test("the same text is stored differently each time", () => assert.notStrictEqual(box.seal("same"), box.seal("same")));
  await t.test("a changed value is refused", () => {
    const parts = box.seal("secret text").split(".");
    const enc = Buffer.from(parts[2], "base64");
    enc[0] ^= 1;
    assert.throws(() => box.open([parts[0], parts[1], enc.toString("base64")].join(".")));
  });
});

test("signed notes between the password step and the code step", async t => {
  const signer = keys.signer();
  await t.test("read back while fresh", () => assert.strictEqual(signer.read(signer.sign({ u: "abc" }, 60000)).u, "abc"));
  await t.test("refused after they expire", () => assert.strictEqual(signer.read(signer.sign({ u: "abc" }, -1)), null));
  await t.test("refused when changed", () => {
    const token = signer.sign({ u: "abc" }, 60000);
    const [body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ u: "admin", exp: Date.now() + 60000 })).toString("base64url");
    assert.strictEqual(signer.read(`${forged}.${sig}`), null);
    assert.strictEqual(signer.read(`${body}.AAAA`), null);
    assert.strictEqual(signer.read("garbage"), null);
  });
});

test("passwords and recovery codes", async t => {
  await t.test("a password is stored as a salted hash and checks correctly", async () => {
    const stored = await auth.hashPassword("Tangerine-Violin-Harbour-52");
    assert.match(stored, /^scrypt\$/);
    assert.doesNotMatch(stored, /Tangerine/);
    assert.strictEqual(await auth.verifyPassword("Tangerine-Violin-Harbour-52", stored), true);
    assert.strictEqual(await auth.verifyPassword("tangerine-violin-harbour-52", stored), false);
    assert.notStrictEqual(await auth.hashPassword("Tangerine-Violin-Harbour-52"), stored);   // a new salt each time
  });
  await t.test("recovery codes are 8, different, and only their hashes are kept", () => {
    const { plain, hashes } = auth.newRecoveryCodes();
    assert.strictEqual(plain.length, 8);
    assert.strictEqual(new Set(plain).size, 8);
    assert.match(plain[0], /^[0-9a-f]{5}-[0-9a-f]{5}$/);
    assert.strictEqual(hashes[0], auth.sha256(auth.normaliseRecovery(plain[0].toUpperCase() + " ")));   // typed in capitals with a space
  });
  await t.test("what is still to do before a person can use the dashboard", () => {
    delete process.env.REQUIRE_2FA;
    assert.deepStrictEqual(auth.restrictionsOf({ role: "admin", mustChangePassword: true, totpEnabled: false }), { changePassword: true, setupTwoStep: false });
    process.env.REQUIRE_2FA = "admin,manager";
    assert.deepStrictEqual(auth.restrictionsOf({ role: "admin", mustChangePassword: false, totpEnabled: false }), { changePassword: false, setupTwoStep: true });
    assert.deepStrictEqual(auth.restrictionsOf({ role: "viewer", mustChangePassword: false, totpEnabled: false }), { changePassword: false, setupTwoStep: false });
    assert.deepStrictEqual(auth.restrictionsOf({ role: "admin", mustChangePassword: false, totpEnabled: true }), { changePassword: false, setupTwoStep: false });
    delete process.env.REQUIRE_2FA;
  });
  await t.test("wrong tries lock a username and, separately, an address", () => {
    const ip = "10.1.1.1";
    for (let i = 0; i < 5; i++) auth.recordFail(ip, "sam");
    assert.strictEqual(auth.isLocked(ip, "sam"), true);
    assert.strictEqual(auth.isLocked(ip, "someone-else"), false);
    for (let i = 0; i < 20; i++) auth.recordFail("10.2.2.2", "user" + i);
    assert.strictEqual(auth.isLocked("10.2.2.2", "brand-new"), true);
    auth.clearFails(ip, "sam");
    assert.strictEqual(auth.isLocked(ip, "sam"), false);
  });
});

test("encrypted backups", async t => {
  const { encryptBackup, decryptBackup } = require("../backup-lib");
  const plain = JSON.stringify({ users: [{ username: "sam", passwordHash: "scrypt$..." }], note: "x".repeat(2000) });
  const pass = "a long enough backup passphrase";
  await t.test("round trip, and the file does not contain the text", () => {
    const file = encryptBackup(plain, pass);
    assert.ok(!file.includes("passwordHash"));
    assert.ok(file.length < plain.length);            // compressed
    assert.strictEqual(decryptBackup(file, pass), plain);
  });
  await t.test("a wrong passphrase is refused", () => assert.throws(() => decryptBackup(encryptBackup(plain, pass), "another passphrase here"), /passphrase is wrong/));
  await t.test("a changed file is refused", () => {
    const file = encryptBackup(plain, pass);
    file[file.length - 5] ^= 1;
    assert.throws(() => decryptBackup(file, pass), /damaged or has been changed/);
  });
  await t.test("something that is not a backup is refused", () => assert.throws(() => decryptBackup(Buffer.from("hello"), pass), /not an ExAhTech backup/));
  await t.test("a weak passphrase is refused", () => assert.throws(() => encryptBackup(plain, "short"), /at least 12/));
});
