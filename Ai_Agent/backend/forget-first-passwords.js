// Removes the first sign-in passwords (ADMIN_PASSWORD, MANAGER_PASSWORD, VIEWER_PASSWORD) from backend/.env.
// Run it once everyone has chosen their own password. After that those lines are out of date, and a password is better not kept in a file.
const fs = require("fs");
const path = require("path");

const file = path.join(__dirname, ".env");
const text = fs.readFileSync(file, "utf8");
const kept = text.split(/\r?\n/).filter(line => !/^(ADMIN|MANAGER|VIEWER)_PASSWORD=/.test(line));
const removed = text.split(/\r?\n/).length - kept.length;
fs.writeFileSync(file, kept.join("\n"));
console.log(removed ? `Removed ${removed} first-sign-in password line${removed === 1 ? "" : "s"} from backend/.env.` : "There were no first-sign-in passwords in backend/.env.");
