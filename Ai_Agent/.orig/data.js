// ---------------------------------------------------------------
// Contact-centre data. Replace with your real agents, queues and contacts.
// type: "ai" | "human"   status: "handling" | "available" | "paused" | "offline"
// ---------------------------------------------------------------
const AGENTS = [
  { id: "AIA", name: "Aria",       type: "ai",    skill: "Support", channels: ["Voice", "Chat"],      status: "handling",  qa: 92, aht: 3.1, fcr: 81, containment: 74 },
  { id: "AIB", name: "Bolt",       type: "ai",    skill: "Billing", channels: ["WhatsApp", "Chat"],   status: "handling",  qa: 89, aht: 2.6, fcr: 78, containment: 69 },
  { id: "AIC", name: "Cora",       type: "ai",    skill: "Sales",   channels: ["Chat", "WhatsApp"],   status: "available", qa: 90, aht: 3.4, fcr: 76, containment: 63 },
  { id: "HNA", name: "Thandi M.",  type: "human", skill: "Support", channels: ["Voice"],              status: "handling",  qa: 94, aht: 6.2, fcr: 88 },
  { id: "HNB", name: "Pieter V.",  type: "human", skill: "Billing", channels: ["Voice", "Chat"],      status: "handling",  qa: 91, aht: 7.0, fcr: 85 },
  { id: "HNC", name: "Lerato N.",  type: "human", skill: "Sales",   channels: ["Voice", "WhatsApp"],  status: "available", qa: 96, aht: 5.4, fcr: 90 },
  { id: "HND", name: "Sipho K.",   type: "human", skill: "Tech",    channels: ["Voice", "Chat"],      status: "paused",    qa: 88, aht: 8.1, fcr: 83 },
  { id: "HNE", name: "Ayanda R.",  type: "human", skill: "Tech",    channels: ["Voice"],              status: "offline",   qa: 90, aht: 7.6, fcr: 84 }
];

// Escalations: AI conversations waiting for a person. waitSec = seconds waited so far.
const ESCALATIONS = [
  { id: "E-1042", from: "Bolt", channel: "WhatsApp", skill: "Billing", reason: "Refund above the AI approval limit", waitSec: 211 },
  { id: "E-1041", from: "Aria", channel: "Voice",    skill: "Support", reason: "Customer asked for a supervisor",    waitSec: 94 },
  { id: "E-1043", from: "Cora", channel: "Chat",     skill: "Sales",   reason: "Complex contract question",          waitSec: 38 }
];

// Queues by skill group.
const QUEUES = [
  { skill: "Support", waiting: 3, longestSec: 124, sl: 82 },
  { skill: "Billing", waiting: 2, longestSec: 201, sl: 74 },
  { skill: "Sales",   waiting: 1, longestSec: 35,  sl: 91 },
  { skill: "Tech",    waiting: 0, longestSec: 0,   sl: 95 }
];

// Contacts handled today, by channel.
const CHANNELS = [
  { name: "Voice",     n: 1280 },
  { name: "Chat",      n: 940 },
  { name: "WhatsApp",  n: 612 }
];

const DAYS = 14;
const SERIES = ["#0F7C7A", "#2B5C8A", "#6B4FA0", "#D9962B", "#B5543F", "#6C8E3B", "#3E9BB5", "#2E3D49"];
const STATUS_BASE = { handling: 7, available: 5, paused: 2, offline: 0.5 };

// Deterministic generator so the sample history stays the same on reload.
function rng(seed) {
  let h = 2166136261;
  for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  if (h === 0) h = 1;
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; };
}

AGENTS.forEach((a, i) => {
  const r = rng(a.id);
  a.color = SERIES[i % SERIES.length];
  a.history = Array.from({ length: DAYS }, (_, d) => {
    if (a.status === "offline" && d < DAYS - 3) return Math.round(r() * 2);
    const trend = 0.8 + (d / (DAYS - 1)) * 0.4;
    return Math.max(0, Math.round(STATUS_BASE[a.status] * trend * (0.55 + r() * 0.9)));
  });
  a.today = a.history[DAYS - 1];
  a.total = a.history.reduce((s, v) => s + v, 0);
  a.score = Math.round(a.qa);
});

// ---------- Workforce (WFM) sample data. Browser-only, no server needed. ----------
const TIMEZONE = "Africa/Johannesburg"; // SAST, UTC+2
const NOW_INTERVAL = 26;                // 14:30 SAST. Later intervals have no actuals yet.

// Human agents: [shift start hour, shift end hour, contracted hours per week]
const SHIFT_BY_ID = { HNA: [8, 16, 40], HNB: [9, 17, 42], HNC: [10, 18, 40], HND: [8, 16, 42], HNE: [12, 20, 45] };

AGENTS.forEach(a => {
  const r = rng(a.id + "wfm");
  if (a.type === "human") {
    const [start, end, hours] = SHIFT_BY_ID[a.id];
    a.shift = [start, end];
    a.contracted = hours;
    a.adherence = 88 + Math.round(r() * 10);
    a.occupancy = 66 + Math.round(r() * 18);
    a.shrinkage = 12 + Math.round(r() * 10);
  } else {
    a.shift = null;
    a.contracted = null;
    a.adherence = null;
    a.occupancy = 70 + Math.round(r() * 15);
    a.shrinkage = null;
  }
});

function gauss(x, mean, spread) { return Math.exp(-((x - mean) ** 2) / (2 * spread * spread)); }

// Builds 48 fifteen-minute intervals from 08:00 to 20:00 SAST.
function buildIntervals() {
  const r = rng("intervals");
  return Array.from({ length: 48 }, (_, i) => {
    const hour = 8 + i / 4;
    const time = `${String(Math.floor(hour)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`;
    const forecast = Math.round(20 + 40 * gauss(hour, 11, 1.8) + 30 * gauss(hour, 15, 1.5));
    const scheduled = AGENTS.filter(a => a.shift && hour >= a.shift[0] && hour < a.shift[1]).length;
    const required = Math.ceil((forecast * 0.3 * 5.5) / 15 / 0.85); // human staff needed, assuming AI handles about 70%
    const past = i <= NOW_INTERVAL;
    return {
      time, forecast, required, scheduled,
      actual: past ? Math.round(forecast * (0.88 + r() * 0.24)) : null,
      loggedIn: past ? Math.max(0, scheduled - (r() < 0.25 ? 1 : 0)) : null
    };
  });
}

let INTERVALS = buildIntervals();