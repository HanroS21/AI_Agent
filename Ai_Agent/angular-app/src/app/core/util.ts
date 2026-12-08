// Small formatting and time helpers, ported from the plain JavaScript version.

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const fmtHour = (h: number) => `${String(h).padStart(2, '0')}:00`;
export const avg = (arr: number[]) => (arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0);
export const fmtPct = (n: number, d = 0) => `${n.toFixed(d)}%`;
export const num = (x: number) => x.toLocaleString('en-ZA');

// Dates and hours use non-breaking spaces so a table cell never splits "28 Feb 2027" across two lines.
export const nb = (s: string) => s.replace(/ /g, ' ');
export const fmtDate = (s: string) =>
  nb(new Date(s + 'T00:00:00').toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' }));
export const daysTo = (s: string) => {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((new Date(s + 'T00:00:00').getTime() - t.getTime()) / 864e5);
};

/* ---------- Time zones ---------- */
// Minutes a time zone is ahead of UTC right now. This follows daylight saving, so it is right all year.
export function tzOffsetMin(tz: string, date = new Date()): number {
  const parts: Record<string, number> = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    })
      .formatToParts(date)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, Number(p.value)]),
  );
  const asUtc = Date.UTC(parts['year'], parts['month'] - 1, parts['day'], parts['hour'], parts['minute'], parts['second']);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

// A short name for a zone: SAST for Johannesburg, otherwise GMT plus the offset, for example GMT+3.
export function tzLabel(tz: string): string {
  if (tz === 'Africa/Johannesburg') return 'SAST';
  const m = tzOffsetMin(tz);
  if (m === 0) return 'GMT';
  const a = Math.abs(m);
  return `GMT${m > 0 ? '+' : '-'}${Math.floor(a / 60)}${a % 60 ? ':' + String(a % 60).padStart(2, '0') : ''}`;
}

// The time now in a zone, as HH:MM.
export const timeIn = (tz: string) =>
  new Date().toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/* ---------- Opening hours ---------- */
export const DAY_INDEX: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export const fmtH = (x: number) => {
  const t = ((Math.round(x * 60) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

export function dayText(days: number[]): string {
  const key = days.join('');
  if (key === '12345') return 'Mon to Fri';
  if (key === '123456') return 'Mon to Sat';
  if (days.length === 7) return 'Every day';
  return days.map((d) => Object.keys(DAY_INDEX)[d - 1]).join(', ');
}
