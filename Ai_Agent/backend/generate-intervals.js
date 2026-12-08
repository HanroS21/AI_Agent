// Writes one ordinary weekday of realistic 15-minute intervals to backend/data/intervals.csv, using the rules in
// angular-app/src/app/core/sample-data.ts. Run: npm run intervals   then   npm run seed   to load it into MongoDB.
const fs = require("fs");
const path = require("path");
const { createData } = require("../angular-app/src/app/core/sample-data.ts");

const day = createData({}).buildDay(1);
const rows = ["time,forecast,actual,required,scheduled,loggedin", ...day.map(r => [r.time, r.forecast, r.actual, r.required, r.scheduled, r.loggedIn].join(","))];
fs.mkdirSync(path.join(__dirname, "data"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "data", "intervals.csv"), rows.join("\n") + "\n");
console.log(`Wrote ${rows.length - 1} intervals. Short-staffed intervals: ${day.filter(r => r.loggedIn < r.required).length}.`);
