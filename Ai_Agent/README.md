# ExAhTech management dashboard

| Folder | What it is |
|---|---|
| `angular-app` | The dashboard (Angular). Pages are in `src/app/views`, shared parts in `src/app/shared`, data and calculations in `src/app/core`. |
| `backend` | The API (Node, Express, MongoDB). It also serves the built dashboard. |
| `.orig` | Hidden archive of earlier versions of the dashboard (plain JavaScript). Not used by anything, and safe to delete. |

## Signing in

The dashboard needs a sign-in before anything can be seen or changed.

| Role | Can do |
|---|---|
| **Viewer** | Look at every page. |
| **Manager** | Everything a viewer can, plus snooze or mark alerts as handled, and change the Settings. |
| **Administrator** | Everything a manager can, plus import intervals and replace the data lists. |

- The first three accounts (`admin`, `manager`, `viewer`) are made by `npm run seed:users`. Their first passwords were made up and saved in **`backend/.env`** (never printed, and `.env` is not shared). Each person must choose their own at the first sign-in. Once everyone has, run `npm run forget-first-passwords` to remove those lines from `.env`.
- Add a person, or reset a password or role: `npm run create-user -- <username> <admin|manager|viewer> "Display name"` in the `backend` folder. The password is typed when asked, so it never appears in your command history. The person must choose their own at their first sign-in.
- Passwords are stored as salted `scrypt` hashes, never as text. The browser holds a random token in an `HttpOnly`, `SameSite=Strict` cookie; only a hash of it is kept in MongoDB.
- A session ends after 8 hours of inactivity (24 hours at most). Five wrong tries for the same username, or twenty from the same address, pause sign-in for 15 minutes (restarting the server clears this).
- The API listens on this computer only. Before putting it on a network, serve it over HTTPS (the cookie is marked `Secure` automatically when the page is on HTTPS).

## Security

| Protection | What it does | How |
|---|---|---|
| **HTTPS** | Passwords and the sign-in cookie are encrypted on the way. | `npm run make-cert`, then `npm start` and open https://localhost:3000. A real server uses `backend/Caddyfile`. |
| **Password rules** | At least 12 characters, not a common password, no runs of keys, no name or username inside it. | Enforced everywhere a password is set. |
| **First password must be replaced** | A made-up or reset password lets someone in once. They then choose their own before anything else opens. | Automatic for new and reset accounts. `npm run force-password-change` asks everyone to choose again. |
| **Two-step sign-in** | A 6-digit code from an authenticator app, as well as the password. Eight one-time recovery codes are given when it is turned on. | Each person turns it on under **Account and security**. To make it compulsory, set `REQUIRE_2FA=admin,manager` in `backend/.env`. |
| **Audit log** | Who signed in, who failed, who changed settings or data, and from where. Kept for 180 days. Passwords and codes are never written to it. | Administrators: **Audit log** in the menu. Everyone sees their own history under Account and security. |
| **MongoDB login** | Optional, and currently **off**. When on, the database refuses anyone without an account, even on this computer. | See "MongoDB login" below. |
| **Encrypted backups** | The whole database in one file that only the passphrase can open. | `npm run backup` and `npm run restore`. |

### HTTPS on this computer

`npm run make-cert` makes a certificate in `backend/certs`. Your browser warns about it until you trust it, because you made it yourself. To trust it on this computer, run this once in PowerShell (it adds the certificate for your account only):

```powershell
certutil -user -addstore Root "C:\path\to\Ai_Agent\backend\certs\localhost.pem"
```

`npm run start:http` runs without HTTPS if you need to. A plain `http://localhost:3080` address is sent to the https one. Do not turn on `HSTS` with this certificate.

### Two-step sign-in

- Turn it on under **Account and security**: scan the picture with Microsoft Authenticator, Google Authenticator or Authy, type the code it shows, and save the eight recovery codes.
- A code can only be used once, and a wrong code counts towards the sign-in limit.
- Lost phone and lost recovery codes: an administrator runs `npm run reset-2fa -- <username>`. The person signs in with their password and sets it up again.
- The two-step key is stored encrypted (`DATA_KEY` in `.env`); recovery codes are stored as hashes.

### MongoDB login (currently OFF)

MongoDB is set up so that anyone or any program on this computer can open it without a password. It still listens on this computer only, not on the network. Connect in Compass with `mongodb://127.0.0.1:27017`.

To put a password on it again:

1. `npm run mongo:users` makes two accounts with made-up passwords saved in `backend/.env`: **exahtech_app** (this database only, used by the dashboard) and **exahtech_root** (everything, for Compass).
2. Run `backend/enable-mongo-auth.ps1` in PowerShell **as administrator**. It turns on `authorization` and restarts the MongoDB service.
3. Restart the dashboard. In Compass, connect with `mongodb://exahtech_root:<MONGO_ROOT_PASSWORD from .env>@127.0.0.1:27017/?authSource=admin`.

To turn it off again, run `backend/disable-mongo-auth.ps1` as administrator, then put `MONGODB_URI=mongodb://127.0.0.1:27017/exahtech` back in `.env` and restart the dashboard.

### Backups

`npm run backup` writes `backend/backups/exahtech-<date>.exbak` (the newest 14 are kept). The passphrase is `BACKUP_PASSPHRASE` in `backend/.env`. **Keep a copy of it somewhere else**, such as a password manager: without it a backup cannot be opened. `npm run restore -- backups/<file>` checks a backup; add `--yes` to put it back, which replaces what is in the database now. Schedule `npm run backup` with Windows Task Scheduler (daily is sensible) and copy the backups off this computer.

## Run it

MongoDB must be running (it is installed as a Windows service).

```powershell
cd backend
npm run seed        # first time only, or to reset the data
npm start           # then open http://localhost:3000
```

After changing the Angular code:

```powershell
cd backend
npm run build:web
```

For live reloading while editing, run `npx ng serve` inside `angular-app` and open http://localhost:4200. It reads data from the backend on port 3000.

## How the sample data is built

The sample figures are generated, not typed in, so they hang together:

- **Clients** hold the monthly contacts (about 28,700 across five clients). Everything else follows from them: about 1,300 contacts on a weekday, about two thirds handled by the AI agents, the rest by the 12 people.
- **Intervals** (`backend/data/intervals.csv`) follow a real day: a morning peak, a lunch dip, a smaller afternoon peak and a quiet evening. Actual contacts vary around the forecast. Scheduled people are worked out from each person's shift, lunch and breaks. Logged in is lower now and then (late, absent, short unplanned breaks). Required is the workload divided by 85% busy.
- **Agents** show who is working right now from the same schedule (offline outside their shift, paused on a break), and the contacts each handled build up through the day.
- **Today figures** (channels, Exodus AI suggestions, Dial IQ calls, flagged answers) grow as the day goes on. Before 08:00 the last full day is shown.

To regenerate the interval file after changing the rules in `angular-app/src/app/core/sample-data.ts`:

```powershell
cd backend
npm run intervals
npm run seed
```

## Tests

```powershell
cd angular-app
npm test
```

58 tests cover the formatting helpers, the CSV import, the status and alert rules, shift coverage and the CSV download.

## Email alerts and the morning summary

The server checks the alerts every minute (`backend/alerts-engine.js`, a port of `buildAlerts` in `calc.ts`: change a rule in one, change the other) and emails new ones.
Managers choose who gets what on the Settings page ("Email alerts"). Snoozed and handled alerts stay quiet; an alert is sent once, and what was sent is kept in MongoDB so a restart repeats nothing.
A morning summary (yesterday's results, today's expected staffing gaps, open alerts) goes out at `SUMMARY_TIME` (default 07:30, Johannesburg time).

Nothing is sent until you add `SMTP_HOST` and `MAIL_FROM` (and usually `SMTP_USER` / `SMTP_PASS`) to `backend/.env` (see `.env.example`). Set `NOTIFY_DRY_RUN=1` to print the emails in the console instead.
The first check after setup only records the alerts that are already open, so nobody is flooded. Alerts only go out while the server is running, so run it on an always-on computer.

## What managers can do

- **Alerts:** on the Overview, a manager can mark an alert as handled or snooze it for 1 hour, 4 hours, until tomorrow 08:00 or a week. Everyone sees the same state. Handled and snoozed alerts move to a list under the alerts and can be reopened.
- **Client pages:** click a client's name anywhere to open its own page: trend charts, open items, services, contract and support dates.
- **Trend arrows:** the main tiles show how a figure moved since last month. Last month's figures are the `...Prev` fields on each client in `angular-app/src/app/core/sample-data.ts`.
- **Settings:** targets and thresholds (service level band, renewal warning days, call quality limits, the 85% busy target and more) can be changed on the Settings page. They are saved in MongoDB and apply to everyone.

## Page tools

- **Download tables (CSV)** and **Print or save as PDF** sit under the page title.
- The **colour mode menu** (Light, Dark or System) is in the top bar, left of the agents box. System follows the computer's own setting and changes with it. The choice is remembered in the browser. Dark colours are defined once, in the "Dark mode" block at the end of `angular-app/src/styles.css`. Printing always uses light colours.
- The dashboard reloads its data from MongoDB every minute, and when you return to the tab, so edits made in Compass appear without refreshing.
- Staffed teams for the coverage figures are in the `SHIFT_TEAMS` list. Add a team (name, time zone, hours) in `angular-app/src/app/core/sample-data.ts` and run `npm run seed`, or edit the `SHIFT_TEAMS` document in MongoDB.

## Notes

- The API listens on this computer only. Put it behind HTTPS (see Security) before sharing it.
- Sample dates are fixed on the day you run `npm run seed`. Run it again to refresh them.
- The web files, including the built-in sample data, can be fetched without signing in. Only the data in MongoDB and `backend/data/intervals.csv` (served through the API) need a sign-in. Do not put real figures in `sample-data.ts` if the site will be public.
- The sample data and the rules that build it live in one file, `angular-app/src/app/core/sample-data.ts`. The dashboard uses it when the backend is off, and `npm run seed` and `npm run intervals` read the same file, so there is nothing to keep in step.
