// @ts-nocheck
// The sample data and the rules that build the Intervals page, as one function. This is the only copy: the page uses it when the
// backend is not available, and the backend uses it to fill MongoDB (npm run seed) and to write backend/data/intervals.csv.
// Lists in `REMOTE` (from MongoDB) replace the sample lists of the same name. Derived fields (agent history, client AI contacts,
// shifts, today's running figures) are worked out here. It has no browser-only code, so Node can read it too.
export function createData(REMOTE: any): any {
// ---------------------------------------------------------------
// ExAhTech (Johannesburg): AI-driven communication platform. Exodus AI, Aheeva contact centre technology and BullTech telecoms in one business.
// Everything here is SAMPLE data. Client names and figures are made up.
// Replace the arrays below with your real clients, agents and systems.
// ---------------------------------------------------------------
// Sample dates are set relative to today, so the demo never shows "ended" or "overdue" just because time has passed.
// Replace them with real dates when you connect real data.

const inDays = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

// ---------- Clients ----------
// contacts = handled this month, sl = service level this month (%),
// slTarget = contract target (%), containment = share of contacts the AI resolved alone (%),
// breaches = SLA breaches this month, renewal = contract end date.
// The ...Prev fields are last month's figures, used for the trend arrows.
const CLIENTS = REMOTE.CLIENTS || [
  { id: "KOP", name: "Kopano Retail",     sector: "Retail",     contacts: 6712,  slTarget: 80, sl: 78, abandon: 3.1, csat: 4.4, containment: 71, renewal: inDays(124), breaches: 2, slPrev: 76, abandonPrev: 3.6, csatPrev: 4.3, containmentPrev: 68, contactsPrev: 6498 },
  { id: "LUM", name: "Lumo Insurance",    sector: "Insurance",  contacts: 4483,  slTarget: 85, sl: 79, abandon: 6.8, csat: 4.1, containment: 52, renewal: inDays(34), breaches: 5, slPrev: 82, abandonPrev: 5.4, csatPrev: 4.2, containmentPrev: 50, contactsPrev: 4601 },
  { id: "BCT", name: "BlueCrane Telecom", sector: "Telecoms",   contacts: 12208, slTarget: 80, sl: 82, abandon: 4.2, csat: 4.2, containment: 77, renewal: inDays(215), breaches: 1, slPrev: 80, abandonPrev: 4.6, csatPrev: 4.1, containmentPrev: 74, contactsPrev: 11722 },
  { id: "SAV", name: "Savanna Bank",      sector: "Banking",    contacts: 2987,  slTarget: 90, sl: 91, abandon: 2.0, csat: 4.6, containment: 44, renewal: inDays(65), breaches: 0, slPrev: 90, abandonPrev: 2.3, csatPrev: 4.6, containmentPrev: 41, contactsPrev: 2904 },
  { id: "IKH", name: "Marula Hotels",      sector: "Hospitality", contacts: 2298,  slTarget: 85, sl: 88, abandon: 2.6, csat: 4.5, containment: 38, renewal: inDays(307), breaches: 0, slPrev: 87, abandonPrev: 2.9, csatPrev: 4.4, containmentPrev: 36, contactsPrev: 2251 }
];

const clientName = id => (CLIENTS.find(c => c.id === id) || { name: id }).name;

CLIENTS.forEach(c => {
  c.aiContacts = Math.round((c.contacts * c.containment) / 100);
  c.humanContacts = c.contacts - c.aiContacts;
});

// ---------- Agents ----------
// type: "ai" | "human"   status: "handling" | "available" | "paused" | "offline"
// clients = the client queues this agent works on.
const AGENTS = REMOTE.AGENTS || [
  { id: "AIA", name: "Aria",      type: "ai",    skill: "Support", clients: ["KOP", "BCT"], channels: ["Voice", "Chat"],      status: "handling",  qa: 92, aht: 3.1, fcr: 81, containment: 74 },
  { id: "AIB", name: "Bolt",      type: "ai",    skill: "Billing", clients: ["BCT", "LUM"], channels: ["WhatsApp", "Chat"],   status: "handling",  qa: 89, aht: 2.6, fcr: 78, containment: 69 },
  { id: "AIC", name: "Cora",      type: "ai",    skill: "Sales",   clients: ["KOP", "SAV"], channels: ["Chat", "WhatsApp"],   status: "available", qa: 90, aht: 3.4, fcr: 76, containment: 63 },
  { id: "AID", name: "Dexter",    type: "ai",    skill: "Tech",    clients: ["BCT", "IKH"], channels: ["Voice", "Chat"],      status: "handling",  qa: 87, aht: 3.9, fcr: 74, containment: 58 },
  { id: "HNA", name: "Thandi M.", type: "human", skill: "Support", clients: ["KOP", "BCT"], channels: ["Voice"],              status: "handling",  qa: 94, aht: 6.2, fcr: 88 },
  { id: "HNB", name: "Pieter V.", type: "human", skill: "Billing", clients: ["LUM", "BCT"], channels: ["Voice", "Chat"],      status: "handling",  qa: 91, aht: 7.0, fcr: 85 },
  { id: "HNC", name: "Lerato N.", type: "human", skill: "Sales",   clients: ["KOP", "SAV"], channels: ["Voice", "WhatsApp"],  status: "available", qa: 96, aht: 5.4, fcr: 90 },
  { id: "HND", name: "Sipho K.",  type: "human", skill: "Tech",    clients: ["BCT", "IKH"], channels: ["Voice", "Chat"],      status: "paused",    qa: 88, aht: 8.1, fcr: 83 },
  { id: "HNE", name: "Ayanda R.", type: "human", skill: "Tech",    clients: ["BCT"],        channels: ["Voice"],              status: "handling",  qa: 90, aht: 7.6, fcr: 84 },
  { id: "HNF", name: "Nomsa D.",  type: "human", skill: "Support", clients: ["LUM", "IKH"], channels: ["Voice", "Chat"],      status: "handling",  qa: 93, aht: 6.5, fcr: 87 },
  { id: "HNG", name: "Johan B.",  type: "human", skill: "Billing", clients: ["SAV", "LUM"], channels: ["Voice"],              status: "available", qa: 95, aht: 6.9, fcr: 89 },
  { id: "HNH", name: "Zanele P.", type: "human", skill: "Support", clients: ["KOP", "IKH"], channels: ["Chat", "WhatsApp"],   status: "handling",  qa: 92, aht: 5.9, fcr: 86 },
  { id: "HNI", name: "Tshepo M.", type: "human", skill: "Sales",   clients: ["SAV", "KOP"], channels: ["Voice"],              status: "handling",  qa: 89, aht: 5.7, fcr: 82 },
  { id: "HNJ", name: "Fatima S.", type: "human", skill: "Billing", clients: ["LUM", "SAV"], channels: ["Voice", "Email"],     status: "paused",    qa: 91, aht: 7.3, fcr: 85 },
  { id: "HNK", name: "Kabelo L.", type: "human", skill: "Support", clients: ["BCT", "LUM"], channels: ["Voice"],              status: "available", qa: 87, aht: 6.8, fcr: 81 },
  { id: "HNL", name: "Naledi T.", type: "human", skill: "Support", clients: ["IKH", "KOP"], channels: ["Voice", "Chat"],      status: "offline",   qa: 90, aht: 6.4, fcr: 84 }
];

// AI agent monitoring. esc = handover rate (%), conf = average answer confidence (%),
// flagged = answers flagged for review in a full day (flaggedNow is the running figure for today), latency = seconds to answer, uptime = last 30 days (%).
const AI_STATS = REMOTE.AI_STATS || {
  AIA: { esc: 19, conf: 88, flagged: 6, latency: 1.2, uptime: 99.9 },
  AIB: { esc: 24, conf: 84, flagged: 9, latency: 1.4, uptime: 99.8 },
  AIC: { esc: 28, conf: 82, flagged: 4, latency: 1.1, uptime: 99.9 },
  AID: { esc: 33, conf: 79, flagged: 8, latency: 1.8, uptime: 99.5 }
};

// Escalations: AI conversations waiting for a person. waitSec = seconds waited so far.
const ESCALATIONS = REMOTE.ESCALATIONS || [
  { id: "E-2084", from: "Bolt",   client: "LUM", channel: "Chat",     skill: "Billing", reason: "Disputed debit order",                waitSec: 246 },
  { id: "E-2087", from: "Bolt",   client: "LUM", channel: "WhatsApp", skill: "Billing", reason: "Refund above the AI approval limit",  waitSec: 168 },
  { id: "E-2085", from: "Dexter", client: "IKH", channel: "Voice",    skill: "Tech",    reason: "Caller needs identity verification",  waitSec: 152 },
  { id: "E-2086", from: "Aria",   client: "BCT", channel: "Voice",    skill: "Support", reason: "Customer asked for a supervisor",     waitSec: 94 },
  { id: "E-2088", from: "Cora",   client: "SAV", channel: "Chat",     skill: "Sales",   reason: "Complex contract question",           waitSec: 38 }
];

// Why AI agents hand over to a person this month.
const ESC_REASONS = REMOTE.ESC_REASONS || [
  { reason: "Refund or payment above the AI limit", n: 2411 },
  { reason: "Customer asked for a person",          n: 1968 },
  { reason: "Complex or unusual question",          n: 1402 },
  { reason: "Complaint or upset customer",          n: 884 },
  { reason: "Low AI confidence",                    n: 563 }
];

// Live queues, one per client. sl = service level today (%).
const QUEUES = REMOTE.QUEUES || [
  { client: "KOP", waiting: 3, longestSec: 96,  sl: 80 },
  { client: "LUM", waiting: 4, longestSec: 201, sl: 71 },
  { client: "BCT", waiting: 6, longestSec: 124, sl: 83 },
  { client: "SAV", waiting: 1, longestSec: 35,  sl: 92 },
  { client: "IKH", waiting: 0, longestSec: 0,   sl: 90 }
];

// Share of today's contacts by channel (%). The count for today (n) is worked out below from the contacts so far.
const CHANNELS = REMOTE.CHANNELS || [
  { name: "Voice",    share: 38 },
  { name: "Chat",     share: 27 },
  { name: "WhatsApp", share: 24 },
  { name: "Email",    share: 11 }
];

// ---------- Quality and compliance ----------
const COMPLIANCE = REMOTE.COMPLIANCE || {
  consent: 98.6,        // % of contacts where consent to record and process was captured
  retention: 100,       // % of recordings kept within the retention policy
  cardRedaction: 99.2,  // % of card numbers removed from transcripts
  dsarOpen: 2,          // open data-subject requests under POPIA
  dsarOverdue: 0,
  qaDone: 312,          // QA reviews finished this month
  qaTarget: 400
};

// ---------- People ----------
const PEOPLE = REMOTE.PEOPLE || {
  supportStaff: 8,        // supervisors, QA analysts, trainers, tech support
  attrition: 24,          // annualised, %
  attritionTarget: 20,
  absenteeism: 3.6,       // %
  absenteeismTarget: 4,
  overtimeHours: 142,     // month to date
  vacancies: 3,
  inTraining: 2,          // new hires still ramping up
  trainingDone: 87,       // % of required training complete
  attritionPrev: 25.5, absenteeismPrev: 3.9, trainingDonePrev: 84   // last month
};

const TRAINING_DUE = REMOTE.TRAINING_DUE || [
  { who: "Johan B.",  item: "Card data (PCI-DSS) awareness",   due: inDays(3) },
  { who: "Naledi T.", item: "Number verification (AuthentiCall)",         due: inDays(4) },
  { who: "Thandi M.", item: "POPIA refresher",                  due: inDays(8) },
  { who: "Sipho K.",  item: "Billing system certification",     due: inDays(15) },
  { who: "Kabelo L.", item: "POPIA refresher",                  due: inDays(22) }
];

// ---------- Systems ----------
// The three parts of ExAhTech, as described on exahtech.ai: Exodus AI, Aheeva and BullTech.
const COMPANIES = {
  exahtech: { name: "ExAhTech", about: "Company-wide management, clients and Exodus AI" },
  aheeva:   { name: "Aheeva",   about: "Contact centre technology, 25+ years, used in 23 countries" },
  bulltech: { name: "BullTech", about: "Telecoms: SBC technology, carrier services, unified communications, CLI intelligence and number verification" }
};

// The four ExAhTech service lines, as described on exahtech.ai.
const SERVICE_LINES = [
  { id: "engage",      name: "Engage",      about: "Aheeva 10 omnichannel, AI voice and digital agents, agent assist, case management" },
  { id: "communicate", name: "Communicate", about: "BTVoice cloud UC, TeamsCaller for Microsoft Teams, BT SBC voice infrastructure" },
  { id: "optimize",    name: "Optimize",    about: "Dial IQ, CLI Manager, AuthentiCall, recording, quality monitoring, cost management" },
  { id: "connect",     name: "Connect",     about: "Numbers, porting, SIP trunking and calling plans on the carrier network" }
];

// What each client uses beyond Engage (every client is on Engage, see CLIENTS above).
// A missing line means the client does not buy it.
//   communicate: seats = active users, minutes = voice minutes this month, mos = call quality (1 to 5)
//   optimize:    verified = calls verified, blocked = suspected spoofed calls stopped, recorded = % of calls recorded
//   connect:     channels = SIP channels bought, peak = most used at once, numbers = phone numbers managed,
//                ports = number-porting requests still open, asr = % of calls answered
const SERVICE_USAGE = REMOTE.SERVICE_USAGE || {
  KOP: {
    communicate: { seats: 120, minutes: 47863, mos: 4.3 },
    optimize:    { verified: 6918,  blocked: 38,  recorded: 99.1 },
    connect:     { channels: 60,  peak: 41,  numbers: 35,   ports: 0, asr: 62 }
  },
  LUM: {
    optimize:    { verified: 4312,  blocked: 21,  recorded: 98.3 },
    connect:     { channels: 40,  peak: 29,  numbers: 22,   ports: 1, asr: 58 }
  },
  BCT: {
    optimize:    { verified: 15874, blocked: 287, recorded: 98.4 },
    connect:     { channels: 240, peak: 203, numbers: 1184, ports: 2, asr: 66 }
  },
  SAV: {
    communicate: { seats: 85,  minutes: 31402, mos: 4.4 },
    optimize:    { verified: 3176,  blocked: 83,  recorded: 99.6 },
    connect:     { channels: 30,  peak: 19,  numbers: 18,   ports: 0, asr: 71 }
  },
  IKH: {
    communicate: { seats: 210, minutes: 76614, mos: 4.1 }
  }
};

// status: "ok" | "degraded" | "down". line = the service line the product belongs to.
// owner = which business the product belongs to: "aheeva" or "bulltech". The ExAhTech site does not say who owns every
// Optimize product, so Dial IQ and recording are placed with Aheeva and the CLI and number tools with BullTech. Change owner to move one.
const SYSTEMS = REMOTE.SYSTEMS || [
  { line: "engage", owner: "aheeva",      name: "Aheeva 10 omnichannel engagement", status: "ok",       uptime: 99.95, latency: "85 ms",  note: "Voice, chat, email and messaging" },
  { line: "engage", owner: "aheeva",      name: "AI voice and digital agents",      status: "ok",       uptime: 99.8,  latency: "1.4 s",  note: "Average time to answer" },
  { line: "engage", owner: "aheeva",      name: "Agent assist",                     status: "ok",       uptime: 99.9,  latency: "0.9 s",  note: "" },
  { line: "engage", owner: "aheeva",      name: "Case management and CRM sync",     status: "degraded", uptime: 98.9,  latency: "n/a",    note: "Lumo Insurance sync is retrying" },
  { line: "communicate", owner: "bulltech", name: "BTVoice cloud UC",                 status: "ok",       uptime: 99.96, latency: "60 ms",  note: "" },
  { line: "communicate", owner: "bulltech", name: "TeamsCaller for Microsoft Teams",  status: "ok",       uptime: 99.9,  latency: "75 ms",  note: "" },
  { line: "communicate", owner: "bulltech", name: "BT SBC voice infrastructure",      status: "ok",       uptime: 99.99, latency: "12 ms",  note: "Session border controllers" },
  { line: "optimize", owner: "aheeva",    name: "Dial IQ",                          status: "ok",       uptime: 99.9,  latency: "n/a",    note: "" },
  { line: "optimize", owner: "bulltech",    name: "CLI Manager and mobile CLIs",      status: "ok",       uptime: 99.95, latency: "n/a",    note: "" },
  { line: "optimize", owner: "bulltech",    name: "AuthentiCall",                     status: "ok",       uptime: 99.9,  latency: "180 ms", note: "Number verification" },
  { line: "optimize", owner: "aheeva",    name: "Recording and quality monitoring", status: "ok",       uptime: 100,   latency: "n/a",    note: "Retention policy applied" },
  { line: "connect", owner: "bulltech",     name: "SIP trunking and carrier network", status: "ok",       uptime: 99.97, latency: "42 ms",  note: "Two carriers with automatic failover" },
  { line: "connect", owner: "bulltech",     name: "Numbers and porting",              status: "degraded", uptime: 99.2,  latency: "n/a",    note: "Two ports delayed at the donor carrier" }
];

const INCIDENTS = REMOTE.INCIDENTS || [
  { id: "INC-311", title: "Number porting delays",                  sev: "warn", client: "BlueCrane Telecom", opened: "2 hours ago", status: "Investigating" },
  { id: "INC-310", title: "CRM sync failing for policy look-ups",   sev: "bad",  client: "Lumo Insurance",    opened: "5 hours ago", status: "Waiting on client" },
  { id: "INC-307", title: "Voice quality on one SIP trunk",         sev: "warn", client: "All clients",       opened: "Yesterday",   status: "Resolved" }
];

// ---------- Deployment and support (the Modular Principle) ----------
// hosting = where the modules run, support = service wrap, supportEnds = annual support contract end date,
// modules = what the client has deployed, links = how it connects to their own systems.
// Support tiers run from partner-led basic support to a fully managed ExAhTech service.
const DEPLOYMENTS = REMOTE.DEPLOYMENTS || {
  KOP: { hosting: "Public cloud",  support: "Fully managed",     supportEnds: inDays(93), modules: ["Aheeva 10", "AI agents", "BTVoice", "TeamsCaller", "Dial IQ", "CLI Manager", "AuthentiCall", "SIP trunking"], links: ["SIP", "WebRTC", "REST API"] },
  LUM: { hosting: "Private cloud", support: "Partner-led basic", supportEnds: inDays(74), modules: ["Aheeva 10", "AI agents", "AuthentiCall", "Dial IQ", "CLI Manager", "SIP trunking"],           links: ["SIP", "REST API"] },
  BCT: { hosting: "On premises",   support: "Co-managed",        supportEnds: inDays(185), modules: ["Aheeva 10", "AI agents", "Dial IQ", "CLI Manager", "AuthentiCall", "SIP trunking", "Numbers"], links: ["SIP", "REST API"] },
  SAV: { hosting: "Private cloud", support: "Fully managed",     supportEnds: inDays(65), modules: ["Aheeva 10", "AI agents", "TeamsCaller", "AuthentiCall", "Dial IQ", "CLI Manager", "SIP trunking"], links: ["SIP", "WebRTC", "REST API"] },
  IKH: { hosting: "Public cloud",  support: "Partner-led basic", supportEnds: inDays(277), modules: ["Aheeva", "AI agents", "TeamsCaller"],                                           links: ["SIP", "WebRTC"] }
};

// ---------- Aheeva 10 upgrade ----------
// state: "live" | "upgrading" | "planned". progress = % of the upgrade done. target = planned go-live date.
const UPGRADES = REMOTE.UPGRADES || {
  KOP: { state: "live",      since: inDays(-260) },
  LUM: { state: "upgrading", progress: 74, target: inDays(52) },
  BCT: { state: "live",      since: inDays(-176) },
  SAV: { state: "live",      since: inDays(-100) },
  IKH: { state: "planned",   progress: 0,  target: inDays(80) }
};

// ---------- Exodus AI: predictions and next best actions ----------
// score = how well the model is doing (%), change = points against last month, retrained = date of last training.
const EXODUS_MODELS = REMOTE.EXODUS_MODELS || [
  { name: "Next best action",           about: "Recommends the best next step during a contact",     score: 71, measure: "suggestions accepted",      change: 3,  retrained: inDays(-17), clients: 4 },
  { name: "Contact reason prediction",  about: "Predicts why a customer is getting in touch",        score: 91, measure: "predicted correctly",       change: 1,  retrained: inDays(-30), clients: 5 },
  { name: "Customer behaviour",         about: "Predicts payment, churn and repeat-contact risk",    score: 78, measure: "predicted correctly",       change: -4, retrained: inDays(-89), clients: 3 },
  { name: "Escalation advice",          about: "Decides if a contact should go to a person",         score: 86, measure: "agreed with by supervisors", change: 2,  retrained: inDays(-25), clients: 5 }
];
const EXODUS_TODAY = REMOTE.EXODUS_TODAY || { suggestions: 3148, accepted: 2257, handleTimeChange: -0.7, acceptedPrevPct: 69 }; // a full day. suggestionsNow and acceptedNow are the running figures for today. Handle time change is in minutes
const EXODUS_ACCEPT = REMOTE.EXODUS_ACCEPT || { KOP: 74, LUM: 63, BCT: 72, SAV: 78, IKH: 58 };               // % of next best actions accepted, by client

// ---------- Product deep dives ----------
// Dial IQ campaigns. dialled = calls in a full day (dialledNow is the running figure for today). abandon = % of answered calls the dialer could not connect to an agent.
const DIALIQ = REMOTE.DIALIQ || [
  { name: "Delivery follow-ups", client: "KOP", dialled: 612,  answer: 46, contact: 33, abandon: 1.6 },
  { name: "Premium reminders",   client: "LUM", dialled: 418,  answer: 41, contact: 29, abandon: 2.8 },
  { name: "Win-back offers",     client: "BCT", dialled: 703,  answer: 38, contact: 24, abandon: 2.4 },
  { name: "Bill reminders",      client: "BCT", dialled: 623,  answer: 52, contact: 39, abandon: 1.9 },
  { name: "Card activation",     client: "SAV", dialled: 187,  answer: 58, contact: 47, abandon: 0.9 }
];

// CLI Manager: the phone numbers shown to customers. flagged = numbers currently labelled as spam-likely.
const CLI_POOLS = REMOTE.CLI_POOLS || [
  { client: "KOP", numbers: 35,   flagged: 1,  score: 91, rotated: 4 },
  { client: "LUM", numbers: 22,   flagged: 2,  score: 78, rotated: 7 },
  { client: "BCT", numbers: 1184, flagged: 38, score: 86, rotated: 61 },
  { client: "SAV", numbers: 18,   flagged: 0,  score: 96, rotated: 0 }
];

// AuthentiCall: success = % of verifications that completed, ms = average time to verify.
const AUTHENTICALL = REMOTE.AUTHENTICALL || {
  KOP: { success: 97.8, ms: 210 },
  LUM: { success: 97.2, ms: 310 },
  BCT: { success: 98.9, ms: 160 },
  SAV: { success: 99.2, ms: 180 }
};

// TeamsCaller (Microsoft Teams calling). activeToday = users who made or took a call in a full day (activeNow is the running figure), failed = % of calls that failed.
const TEAMSCALLER = REMOTE.TEAMSCALLER || {
  KOP: { activeToday: 97,  failed: 0.8 },
  SAV: { activeToday: 69,  failed: 0.5 },
  IKH: { activeToday: 162, failed: 1.4 }
};

// ---------- Regions and time zones ----------
// ExAhTech serves customers across Africa, Europe, the Americas and Asia.
const REGIONS = ["Africa", "Europe", "North America", "South America", "Asia"];

// Where each client is. hours = local business hours [open, close] in 24-hour time,
// days = days the client is open (1 = Monday to 7 = Sunday). tz = IANA time zone name.
const LOCATIONS = REMOTE.LOCATIONS || {
  KOP: { country: "South Africa",   region: "Africa",        city: "Johannesburg", tz: "Africa/Johannesburg", hours: [8, 18],  days: [1, 2, 3, 4, 5, 6] },
  LUM: { country: "United Kingdom", region: "Europe",        city: "London",       tz: "Europe/London",       hours: [8, 18],  days: [1, 2, 3, 4, 5] },
  BCT: { country: "Kenya",          region: "Africa",        city: "Nairobi",      tz: "Africa/Nairobi",      hours: [9, 20],  days: [1, 2, 3, 4, 5, 6, 7] },
  SAV: { country: "Brazil",         region: "South America", city: "Sao Paulo",    tz: "America/Sao_Paulo",   hours: [8, 18],  days: [1, 2, 3, 4, 5] },
  IKH: { country: "Singapore",      region: "Asia",          city: "Singapore",    tz: "Asia/Singapore",      hours: [9, 21],  days: [1, 2, 3, 4, 5, 6, 7] }
};

// The contact-centre teams and the hours each one is staffed, in that team's own time zone.
// Coverage on the Clients page counts every team listed here. To add a team, add a line, for example
// { name: "Nairobi", tz: "Africa/Nairobi", hours: [14, 22] }. The Intervals view is for the Johannesburg team.
const SHIFT_TEAMS = REMOTE.SHIFT_TEAMS || [
  { name: "Johannesburg", tz: "Africa/Johannesburg", hours: [8, 20] }
];

// ---------- Settings ----------
// Thresholds that managers can change on the Settings page. Anything missing uses the dashboard's own default.
const SETTINGS = REMOTE.SETTINGS || {};

// ---------- Chart history ----------
const DAYS = 14;
// ExAhTech brand colours: orange and lime green, with darker and lighter tints so 16 agents stay tellable apart.
const SERIES = ["#F15519", "#6AA10A", "#C2500A", "#8CC63F", "#3F6B08", "#F59E5B", "#2F3A1F", "#B8860B",
                "#E04E0B", "#A3C93A", "#7A3E12", "#6B8E23", "#FFB066", "#4F5B3A", "#D97706", "#9CB86B"];

// Deterministic generator so the sample numbers stay the same on reload (and change from one day to the next).
function rng(seed) {
  let h = 2166136261;
  for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  if (h === 0) h = 1;
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; };
}
// A bell-shaped random number around 0 (average 0, spread 1), for the small ups and downs real data has.
const bell = r => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());

// ---------- Workforce (WFM) sample data ----------
const TIMEZONE = "Africa/Johannesburg"; // SAST, UTC+2
const TODAY_KEY = new Date().toLocaleDateString("en-CA", { timeZone: TIMEZONE }); // YYYY-MM-DD in Johannesburg
const TODAY_WEEKDAY = new Date(TODAY_KEY + "T12:00:00").getDay();                  // 0 = Sunday
const HOUR_NOW = Number(new Date().toLocaleTimeString("en-GB", { timeZone: TIMEZONE, hour: "2-digit", hourCycle: "h23" }));

// The last interval of today that has actual numbers. It follows the real time in Johannesburg. The day runs from 08:00 to 20:00.
// Before 08:00 nothing has happened yet today, so the last full day is shown instead.
const NOW_INTERVAL = (() => {
  const [h, m] = new Date().toLocaleTimeString("en-GB", { timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).split(":").map(Number);
  if (h < 8) return 47;
  return Math.max(0, Math.min(47, Math.floor((h + m / 60 - 8) * 4)));
})();
const OPEN_NOW = HOUR_NOW >= 8 && HOUR_NOW < 20;

// Human agents: [shift start hour, shift end hour, contracted hours per week]
const SHIFT_BY_ID = {
  HNA: [8, 16, 40],  HNB: [8, 14, 30],  HND: [8, 14, 30],  HNF: [8, 15, 35],
  HNK: [8, 17, 45],  HNE: [9, 18, 45],  HNG: [9, 15, 30],  HNH: [10, 18, 40],
  HNC: [10, 17, 35], HNJ: [14, 20, 30], HNI: [12, 20, 42], HNL: [14, 20, 30]
};

// How busy the lines are through the day, from 0 to 1 (08:00 to 20:00): a morning peak, a lunch dip, a smaller afternoon peak and a quiet evening.
const LOAD_POINTS = [[8, .42], [8.5, .6], [9, .78], [9.5, .93], [10, 1], [10.5, 1], [11, .96], [11.5, .9], [12, .82], [12.5, .74], [13, .68], [13.5, .66],
                     [14, .72], [14.5, .8], [15, .85], [15.5, .84], [16, .76], [16.5, .66], [17, .55], [17.5, .46], [18, .38], [18.5, .32], [19, .27], [19.5, .24], [20, .22]];
function loadAt(h) {
  for (let i = 1; i < LOAD_POINTS.length; i++) {
    if (h <= LOAD_POINTS[i][0]) {
      const a = LOAD_POINTS[i - 1], b = LOAD_POINTS[i];
      return a[1] + ((b[1] - a[1]) * (h - a[0])) / (b[0] - a[0]);
    }
  }
  return LOAD_POINTS[LOAD_POINTS.length - 1][1];
}
// Busier on Monday, quieter on Friday, much quieter at the weekend. Index 0 = Sunday.
const WEEKDAY_FACTOR = [0.28, 1.1, 1.02, 1.0, 0.98, 0.9, 0.55];
const isWeekday = wd => wd >= 1 && wd <= 5;

// Contacts on an ordinary weekday across all clients, from the clients' monthly contacts (about 22 working days a month).
const monthlyContacts = () => CLIENTS.reduce((s, c) => s + c.contacts, 0);
const dailyContacts = () => monthlyContacts() / 22;
const aiShare = () => CLIENTS.reduce((s, c) => s + c.aiContacts, 0) / Math.max(1, monthlyContacts());
const HUMANS = AGENTS.filter(a => a.type === "human");
const humanAht = () => HUMANS.reduce((s, a) => s + a.aht, 0) / Math.max(1, HUMANS.length); // minutes per contact

// Which people work on a day. On a weekday everyone with a shift. At weekends only a small crew.
function crewFor(weekday) {
  const ids = Object.keys(SHIFT_BY_ID);
  if (weekday === 6) return ids.filter((_, i) => i % 3 === 0);
  if (weekday === 0) return ids.filter((_, i) => i % 6 === 1);
  return ids;
}

// One full day of 15-minute intervals from 08:00 to 20:00 SAST, with every number filled in, and who was where in each of them.
// dayFactor lets the file generator ask for an ordinary weekday (1.0). The page uses today's.
function buildDayModel(dayFactor) {
  const factor = dayFactor === undefined ? WEEKDAY_FACTOR[TODAY_WEEKDAY] : dayFactor;
  const r = rng("sample-day-22"); // a fixed seed, so backend/data/intervals.csv and the page describe the same day (who is absent, who is late)
  const hours = Array.from({ length: 48 }, (_, i) => 8 + i / 4);
  const loads = hours.map(loadAt);
  const scale = (dailyContacts() * factor) / loads.reduce((s, v) => s + v, 0);
  const bias = 0.03 * bell(r); // some days run a little above or below the forecast

  // The forecast for every interval, and so how many people are required, come first: the roster is planned against them.
  const forecasts = hours.map((h, i) => Math.max(1, Math.round(scale * loads[i] * (1 + 0.025 * bell(r)))));
  const requiredRow = forecasts.map(requiredFor); // people needed on the phones at the target busy level (85% unless changed in Settings)

  // Who is where, interval by interval. States: off, break, late, absent, aux, work.
  const ids = Object.keys(SHIFT_BY_ID);
  const crew = crewFor(TODAY_WEEKDAY);
  const long = crew.filter(id => SHIFT_BY_ID[id][1] - SHIFT_BY_ID[id][0] >= 8);
  const absentId = isWeekday(TODAY_WEEKDAY) && r() < 0.7 ? long[Math.floor(r() * long.length)] : null;
  const onShift = (id, i) => crew.includes(id) && hours[i] >= SHIFT_BY_ID[id][0] && hours[i] < SHIFT_BY_ID[id][1];

  // Planned breaks. Everyone on shift counts towards the people available; each lunch (45 minutes) and tea break (15 minutes) is then
  // placed where there are the most people above what is required, so breaks do not open gaps at busy times.
  const available = hours.map((h, i) => ids.filter(id => onShift(id, i)).length);
  const planned = {};   // id -> set of interval numbers that are planned breaks
  const place = (id, len, from, to) => {
    // Try every start between "from" and "to" (hours) that fits inside the shift; take the one with the most spare people.
    let best = -1, bestScore = -Infinity;
    for (let h = from; h + len * 0.25 <= to + 1e-9; h += 0.25) {
      const i0 = Math.round((h - 8) * 4);
      if (i0 < 0 || i0 + len > 48) continue;
      let score = 0;
      for (let j = 0; j < len; j++) score += available[i0 + j] - requiredRow[i0 + j] - 1;   // keep one spare person if possible
      if (score > bestScore + 1e-9) { bestScore = score; best = i0; }
    }
    if (best < 0) return;
    for (let j = 0; j < len; j++) { available[best + j]--; planned[id].add(best + j); }
  };
  crew.slice().sort((x, y) => SHIFT_BY_ID[x][0] - SHIFT_BY_ID[y][0]).forEach(id => {
    const s = SHIFT_BY_ID[id][0], e = SHIFT_BY_ID[id][1];
    planned[id] = new Set();
    place(id, 3, s + 3, Math.min(e - 1.5, s + 5));                 // lunch, 3 to 5 hours into the shift
    place(id, 1, s + 1.5, s + 3);                                 // first tea break
    if (e - s >= 8) place(id, 1, s + 5.5, e - 0.75);              // second tea break on a full day
  });

  const presence = {};
  ids.forEach(id => {
    const s = SHIFT_BY_ID[id][0], e = SHIFT_BY_ID[id][1];
    const lateBy = r() < 0.14 ? 1 : 0;                        // now and then someone logs in a quarter of an hour late
    presence[id] = hours.map((h, i) => {
      if (!onShift(id, i)) return "off";
      if (id === absentId) return "absent";
      if (planned[id].has(i)) return "break";
      if (h < s + lateBy * 0.25) return "late";
      return r() < 0.05 ? "aux" : "work";                     // a short unplanned break
    });
  });

  const rows = hours.map((h, i) => {
    const time = `${String(Math.floor(h)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`;
    const forecast = forecasts[i];
    // Contacts that really arrived: the forecast, plus the day's bias, a busy spell mid-morning and ordinary random variation.
    const spike = isWeekday(TODAY_WEEKDAY) && h >= 10 && h < 11 ? 0.12 * forecast : 0;
    const actual = Math.max(0, Math.round(forecast * (1 + bias) + spike + 0.75 * Math.sqrt(forecast) * bell(r)));
    const required = requiredRow[i];
    let scheduled = 0, loggedIn = 0;
    ids.forEach(id => {
      const st = presence[id][i];
      if (st === "work") { scheduled++; loggedIn++; }
      else if (st === "late" || st === "absent" || st === "aux") scheduled++;
    });
    return { time, forecast, required, scheduled, actual, loggedIn };
  });
  return { rows, presence };
}

// People who must be on the phones for a forecast: the work to do divided by how busy they should be (85% unless changed in Settings).
const requiredFor = forecast => Math.max(1, Math.ceil((forecast * (1 - aiShare()) * humanAht() * 60) / 900 / ((Number.isFinite(SETTINGS.occupancyTarget) && SETTINGS.occupancyTarget > 0 ? SETTINGS.occupancyTarget : 85) / 100)));

const buildDay = dayFactor => buildDayModel(dayFactor).rows;

// Today's intervals: numbers after the current time are not known yet.
function buildIntervals() {
  return buildDay().map((row, i) => (i <= NOW_INTERVAL ? row : { ...row, actual: null, loggedIn: null }));
}

const DAY_MODEL = buildDayModel();
// The share of today's contacts that has arrived so far, used to build "today" numbers up through the day.
const DAY_FRACTION = (() => {
  const total = DAY_MODEL.rows.reduce((s, v) => s + v.forecast, 0);
  return DAY_MODEL.rows.slice(0, NOW_INTERVAL + 1).reduce((s, v) => s + v.forecast, 0) / Math.max(1, total);
})();
const CONTACTS_TODAY = DAY_MODEL.rows.slice(0, NOW_INTERVAL + 1).reduce((s, v) => s + v.actual, 0);

// ---------- Agents: what each handled, and what they are doing right now ----------
const AI_WEIGHT = { AIA: 0.32, AIB: 0.26, AIC: 0.19, AID: 0.23 }; // share of the AI contacts each AI agent takes

// Contacts a person handles in a full day is their share of the human contacts, weighted by shift length and speed.
const dayDates = Array.from({ length: DAYS }, (_, d) => {
  const dt = new Date(TODAY_KEY + "T12:00:00");
  dt.setDate(dt.getDate() - (DAYS - 1 - d));
  return { key: dt.toISOString().slice(0, 10), weekday: dt.getDay() };
});
const shiftWeight = a => (SHIFT_BY_ID[a.id][1] - SHIFT_BY_ID[a.id][0] - 1) / a.aht;

AGENTS.forEach((a, i) => {
  a.color = SERIES[i % SERIES.length];
  a.history = Array(DAYS).fill(0);
});
dayDates.forEach((dk, d) => {
  const r = rng("hist" + dk.key);
  const allContacts = dailyContacts() * WEEKDAY_FACTOR[dk.weekday] * (1 + 0.05 * bell(r));
  const crew = crewFor(dk.weekday);
  const absent = isWeekday(dk.weekday) && r() < 0.7 ? crew[Math.floor(r() * crew.length)] : null;
  // Today comes from the same schedule as the Intervals view, so the people who are absent there handled nothing here.
  const working = d === DAYS - 1
    ? HUMANS.filter(a => (DAY_MODEL.presence[a.id] || []).includes("work"))
    : HUMANS.filter(a => crew.includes(a.id) && a.id !== absent);
  const wsum = working.reduce((s, a) => s + shiftWeight(a), 0) || 1;
  // People can only handle so many contacts in a shift (about 46 each), so on a short-staffed day the AI agents take the rest.
  const humanContacts = Math.min(allContacts * (1 - aiShare()) * (1 + 0.02 * bell(r)), working.length * 46 * (1 + 0.05 * bell(r)));
  const aiContacts = allContacts - humanContacts;
  AGENTS.forEach(a => {
    if (a.type === "ai") a.history[d] = Math.round(aiContacts * (AI_WEIGHT[a.id] || 0.25) * (1 + 0.04 * bell(r)));
    else if (working.includes(a)) a.history[d] = Math.max(0, Math.round(humanContacts * (shiftWeight(a) / wsum) * (1 + 0.07 * bell(r))));
    else a.history[d] = 0;
  });
});

AGENTS.forEach(a => {
  const r = rng(a.id + "now" + TODAY_KEY + NOW_INTERVAL);
  const full = a.history[DAYS - 1];
  if (a.type === "ai") {
    a.history[DAYS - 1] = Math.round(full * DAY_FRACTION);
    a.status = OPEN_NOW && r() < 0.75 ? "handling" : "available";
  } else {
    const row = DAY_MODEL.presence[a.id] || [];
    const worked = row.slice(0, NOW_INTERVAL + 1).filter(s => s === "work").length;
    const all = row.filter(s => s === "work").length || 1;
    a.history[DAYS - 1] = Math.round(full * (worked / all));
    const st = OPEN_NOW ? row[NOW_INTERVAL] : "off";
    a.status = st === "work" ? (r() < 0.72 ? "handling" : "available") : st === "break" || st === "aux" ? "paused" : "offline";
  }
  a.today = a.history[DAYS - 1];
  a.total = a.history.reduce((s, v) => s + v, 0);
  a.score = Math.round(a.qa);
});

// "Today" numbers that build up through the day. The full-day figure is kept next to the running one.
const dayPart = v => Math.round(v * DAY_FRACTION);
CHANNELS.forEach(c => { if (c.share !== undefined) c.n = Math.round((CONTACTS_TODAY * c.share) / 100); });
EXODUS_TODAY.suggestionsNow = dayPart(EXODUS_TODAY.suggestions);
EXODUS_TODAY.acceptedNow = dayPart(EXODUS_TODAY.accepted);
DIALIQ.forEach(d => { d.dialledNow = dayPart(d.dialled); });
Object.values(TEAMSCALLER).forEach(t => { t.activeNow = Math.round(t.activeToday * (0.45 + 0.55 * DAY_FRACTION)); });
Object.values(AI_STATS).forEach(s => { s.flaggedNow = dayPart(s.flagged); });

AGENTS.forEach(a => {
  const r = rng(a.id + "wfm");
  if (a.type === "human") {
    const sh = SHIFT_BY_ID[a.id];
    a.shift = [sh[0], sh[1]];
    a.contracted = sh[2];
    a.adherence = 88 + Math.round(r() * 10);
    a.occupancy = 58 + Math.round(r() * 16);
    a.shrinkage = 12 + Math.round(r() * 10);
  } else {
    a.shift = null;
    a.contracted = null;
    a.adherence = null;
    a.occupancy = 70 + Math.round(r() * 15);
    a.shrinkage = null;
  }
});

// ---------- Trends for each client (last 14 days, today is the last point) ----------
const CLIENT_TRENDS = {};
CLIENTS.forEach(c => {
  const r = rng("trend" + c.id);
  const totalMonthly = monthlyContacts();
  const sl = [], abandon = [], contacts = [], labels = [];
  dayDates.forEach((dk, d) => {
    const t = d / (DAYS - 1);
    const wf = WEEKDAY_FACTOR[dk.weekday];
    labels.push(dk.key);
    // the service level drifts from last month's figure to this month's, with ordinary ups and downs, and ends on today's figure
    const noise = d === DAYS - 1 ? 0 : 1.6 * bell(r) * (dk.weekday === 0 || dk.weekday === 6 ? 0.6 : 1);
    sl.push(Math.round(Math.min(99, Math.max(40, (c.slPrev ?? c.sl) + (c.sl - (c.slPrev ?? c.sl)) * t + noise)) * 10) / 10);
    abandon.push(Math.round(Math.max(0.3, (c.abandonPrev ?? c.abandon) + (c.abandon - (c.abandonPrev ?? c.abandon)) * t + (d === DAYS - 1 ? 0 : 0.5 * bell(r))) * 10) / 10);
    const day = (c.contacts / totalMonthly) * dailyContacts() * wf * (1 + 0.06 * bell(r));
    contacts.push(Math.round(d === DAYS - 1 ? day * DAY_FRACTION : day));
  });
  CLIENT_TRENDS[c.id] = { labels, sl, abandon, contacts };
});

return { CLIENTS, clientName, AGENTS, AI_STATS, ESCALATIONS, ESC_REASONS, QUEUES, CHANNELS, COMPLIANCE, PEOPLE, TRAINING_DUE, COMPANIES, SERVICE_LINES, SERVICE_USAGE, SYSTEMS, INCIDENTS, DEPLOYMENTS, UPGRADES, EXODUS_MODELS, EXODUS_TODAY, EXODUS_ACCEPT, DIALIQ, CLI_POOLS, AUTHENTICALL, TEAMSCALLER, REGIONS, LOCATIONS, SHIFT_TEAMS, SETTINGS, CLIENT_TRENDS, requiredFor, DAYS, SERIES, TIMEZONE, NOW_INTERVAL, buildIntervals, buildDay };
}
