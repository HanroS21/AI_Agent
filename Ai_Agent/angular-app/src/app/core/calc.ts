import { Injectable, inject } from '@angular/core';
import { DataService } from './data.service';
import { DEFAULT_SETTINGS, Settings } from './settings';
import { WfmService } from './wfm.service';
import { AlertItem, TableData, Cell, CellObj, pill } from './models';
import { daysTo, fmtDate, fmtH, fmtPct, num, DAY_INDEX, tzOffsetMin } from './util';

export const STATUS_TEXT: Record<string, string> = { ok: 'Healthy', warn: 'At risk', bad: 'Action needed' };
export const COL = { lime: 'var(--lime)', orange: 'var(--orange)', amber: 'var(--amber)', red: 'var(--red)', grey: 'var(--grey)' };
const STATUS_COLOR: Record<string, string> = { ok: COL.lime, warn: COL.amber, bad: COL.red };
const RANK: Record<string, number> = { ok: 0, warn: 1, bad: 2 };
export const worst = (list: string[]) => list.reduce((w, c) => (RANK[c] > RANK[w] ? c : w), 'ok');

// Which page to open for each kind of alert.
export const ALERT_GO: Record<string, string> = {
  'Service level': 'clients', 'Abandoned contacts': 'clients', 'Contract renewal': 'clients', 'Support contract': 'clients', Coverage: 'clients',
  'Aheeva 10 upgrade': 'aheeva', 'Dial IQ': 'aheeva', Engage: 'aheeva', Optimize: 'aheeva',
  Communicate: 'bulltech', Connect: 'bulltech', 'CLI Manager': 'btproducts', AuthentiCall: 'btproducts', TeamsCaller: 'btproducts',
  'Exodus AI': 'exodus', Systems: 'systems', Escalation: 'live', Staffing: 'wfm', People: 'people', 'AI quality': 'perf',
};

// The management logic: statuses, alerts, totals and the tables that several pages share.
@Injectable({ providedIn: 'root' })
export class Calc {
  private data = inject(DataService);
  private wfm = inject(WfmService);
  private get d() { return this.data.d; }
  /** The thresholds in use: the defaults, with anything a manager has changed on the Settings page. */
  get s(): Settings {
    // only real numbers count, so a bad value in the database cannot break the pages
    const mine = Object.fromEntries(Object.entries(this.d.SETTINGS ?? {}).filter(([k, v]) => k in DEFAULT_SETTINGS && typeof v === 'number' && Number.isFinite(v)));
    return { ...DEFAULT_SETTINGS, ...mine };
  }

  /** A client's name as a link to its own page. */
  clientLink(c: any, sub?: string): CellObj {
    return { text: c.name, strong: true, href: '#/clients/' + c.id, sub };
  }
  clientLinkById(id: string): CellObj {
    const c = this.d.CLIENTS.find((x: any) => x.id === id);
    return c ? this.clientLink(c) : { text: this.d.clientName(id), strong: true };
  }

  /* ---------- Totals ---------- */
  totals() {
    const C: any[] = this.d.CLIENTS;
    const sum = (f: (c: any) => number) => C.reduce((s, c) => s + f(c), 0);
    const contacts = sum((c) => c.contacts);
    const ai = sum((c) => c.aiContacts);
    return {
      contacts, ai, human: contacts - ai,
      csat: sum((c) => c.csat * c.contacts) / contacts,
      containment: (ai / contacts) * 100,
      abandon: sum((c) => c.abandon * c.contacts) / contacts,
    };
  }

  /** The same totals for last month, from the clients' ...Prev figures. Used for trend arrows. */
  totalsPrev() {
    const C: any[] = this.d.CLIENTS;
    const sum = (f: (c: any) => number) => C.reduce((s, c) => s + f(c), 0);
    const contacts = sum((c) => c.contactsPrev ?? c.contacts);
    return {
      contacts,
      csat: sum((c) => (c.csatPrev ?? c.csat) * (c.contactsPrev ?? c.contacts)) / contacts,
      containment: (sum((c) => ((c.containmentPrev ?? c.containment) / 100) * (c.contactsPrev ?? c.contacts)) / contacts) * 100,
      abandon: sum((c) => (c.abandonPrev ?? c.abandon) * (c.contactsPrev ?? c.contacts)) / contacts,
      meeting: C.filter((c) => (c.slPrev ?? c.sl) >= c.slTarget).length,
    };
  }

  /* ---------- Service lines ---------- */
  private mkStatus(cls: string, extra: any = {}) {
    return { used: true, cls, text: STATUS_TEXT[cls], color: STATUS_COLOR[cls], ...extra };
  }

  // How one client is doing on one service line. Returns { used: false } if they do not buy it.
  lineStatus(c: any, id: string): any {
    if (id === 'engage') {
      const gap = c.sl - c.slTarget;
      return this.mkStatus(gap >= 0 ? 'ok' : gap >= -this.s.slRiskBand ? 'warn' : 'bad', { value: `${c.sl}%`, detail: `target ${c.slTarget}%` });
    }
    const u = (this.d.SERVICE_USAGE[c.id] || {})[id];
    if (!u) return { used: false };
    if (id === 'communicate') {
      return this.mkStatus(u.mos >= this.s.mosHealthy ? 'ok' : u.mos >= this.s.mosRisk ? 'warn' : 'bad', { value: `${u.seats} seats`, detail: `quality ${u.mos.toFixed(1)}`, u });
    }
    if (id === 'optimize') {
      return this.mkStatus(u.recorded >= this.s.recordHealthy ? 'ok' : u.recorded >= this.s.recordRisk ? 'warn' : 'bad', { value: `${u.recorded}%`, detail: 'calls recorded', u });
    }
    const util = (u.peak / u.channels) * 100;
    return this.mkStatus(util > this.s.chanBad ? 'bad' : util >= this.s.chanRisk || u.asr < this.s.asrMin ? 'warn' : 'ok', { value: `${util.toFixed(0)}%`, detail: 'channels at peak', util, u });
  }

  clientStatus(c: any) { return this.lineStatus(c, 'engage'); }

  // The worst result across every service line the client uses.
  clientOverall(c: any) {
    const cls = worst(this.d.SERVICE_LINES.map((l: any) => this.lineStatus(c, l.id)).filter((s: any) => s.used).map((s: any) => s.cls));
    return { cls, text: STATUS_TEXT[cls], color: STATUS_COLOR[cls] };
  }

  lineAlertText(id: string, s: any) {
    if (id === 'communicate') return `Call quality is ${s.u.mos.toFixed(1)} of 5. Healthy is ${this.s.mosHealthy.toFixed(1)} or more.`;
    if (id === 'optimize') return `Only ${s.u.recorded}% of calls are recorded. Aim for ${this.s.recordHealthy}% or more.`;
    return `${s.u.peak} of ${s.u.channels} channels were in use at peak (${s.util.toFixed(0)}%).${s.u.asr < this.s.asrMin ? ' The answer rate is low.' : ' Plan more capacity.'}`;
  }

  // Totals for one service line across the clients that use it, plus the health of its products.
  lineSummary(id: string) {
    const C: any[] = this.d.CLIENTS;
    const users = C.filter((c) => this.lineStatus(c, id).used);
    const sts = users.map((c) => this.lineStatus(c, id));
    const comps: any[] = this.d.SYSTEMS.filter((s: any) => s.line === id);
    const sum = (f: (c: any) => number) => users.reduce((t, c) => t + f(c), 0);
    const compCls = comps.some((s) => s.status === 'down') ? 'bad' : comps.some((s) => s.status !== 'ok') ? 'warn' : 'ok';
    const cls = worst([compCls, ...sts.map((s) => s.cls)]);
    const out = { cls, healthy: comps.filter((s) => s.status === 'ok').length, total: comps.length };
    const u = (c: any) => this.d.SERVICE_USAGE[c.id][id];

    if (id === 'engage') {
      const contacts = sum((c) => c.contacts);
      const ai = sum((c) => c.aiContacts);
      return { ...out, big: num(contacts), bigLabel: 'contacts this month',
        stats: [['Clients', users.length], ['Resolved by AI', fmtPct((ai / contacts) * 100)], ['Meeting target', `${users.filter((c) => c.sl >= c.slTarget).length} of ${users.length}`]] as [string, string | number][] };
    }
    if (id === 'communicate') {
      return { ...out, big: num(sum((c) => u(c).seats)), bigLabel: 'active seats',
        stats: [['Clients', users.length], ['Voice minutes', `${Math.round(sum((c) => u(c).minutes) / 1000)}k`], ['Call quality', (sum((c) => u(c).mos) / users.length).toFixed(1)]] as [string, string | number][] };
    }
    if (id === 'optimize') {
      return { ...out, big: num(sum((c) => u(c).verified)), bigLabel: 'calls verified',
        stats: [['Clients', users.length], ['Spoofs stopped', num(sum((c) => u(c).blocked))], ['Recorded', fmtPct(sum((c) => u(c).recorded) / users.length, 1)]] as [string, string | number][] };
    }
    const peak = sum((c) => u(c).peak);
    const cap = sum((c) => u(c).channels);
    return { ...out, big: fmtPct((peak / cap) * 100), bigLabel: 'of channels used at peak',
      stats: [['Clients', users.length], ['Numbers', num(sum((c) => u(c).numbers))], ['Open ports', sum((c) => u(c).ports)]] as [string, string | number][] };
  }

  matrixCell(c: any, id: string): Cell {
    const s = this.lineStatus(c, id);
    return s.used ? { pill: [s.cls, s.text], sub: `${s.value} · ${s.detail}` } : { muted: 'Not used' };
  }

  /* ---------- Deployment, upgrades, models ---------- */
  supportDays(c: any) { return daysTo(this.d.DEPLOYMENTS[c.id].supportEnds); }

  upgradeStatus(id: string): any {
    const u = this.d.UPGRADES[id];
    if (u.state === 'live') return { cls: 'ok', text: 'Live', progress: 100, color: COL.lime, note: `On Aheeva 10 since ${fmtDate(u.since)}` };
    const dd = daysTo(u.target);
    if (u.state === 'upgrading') {
      const risk = u.progress < this.s.upgradeProgress && dd <= this.s.upgradeDays;
      return { cls: risk ? 'warn' : 'ok', text: risk ? 'At risk' : 'Upgrading', progress: u.progress, risk, color: risk ? COL.amber : COL.orange,
        note: `Go-live ${fmtDate(u.target)}${dd >= 0 ? `, in ${dd} days` : ', overdue'}` };
    }
    return { cls: 'plain', text: 'Planned', progress: 0, color: COL.grey, note: `Planned for ${fmtDate(u.target)}` };
  }

  modelDue = (m: any) => m.change <= -this.s.modelDropPoints || -daysTo(m.retrained) > this.s.modelRetrainDays;

  /* ---------- Regions ---------- */
  // Is the client open at this moment, in their own time zone?
  isOpenNow(loc: any): boolean {
    const p: Record<string, string> = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', { timeZone: loc.tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(new Date()).map((x) => [x.type, x.value]),
    );
    const h = Number(p['hour']) + Number(p['minute']) / 60;
    return loc.days.includes(DAY_INDEX[p['weekday']]) && h >= loc.hours[0] && h < loc.hours[1];
  }

  /** The staffed teams, for example "Johannesburg 08:00 to 20:00". */
  teamsText(): string {
    return this.d.SHIFT_TEAMS.map((t: any) => `${t.name} ${fmtH(t.hours[0])} to ${fmtH(t.hours[1])}`).join(', ');
  }

  // The client's open hours expressed in Johannesburg time, and how much of that the staffed teams cover.
  // Each team's hours are moved into SAST first, and overlapping teams are only counted once.
  coverage(loc: any) {
    const toSast = (tz: string) => (tzOffsetMin(this.d.TIMEZONE) - tzOffsetMin(tz)) / 60; // hours to add to local time to get SAST
    const s = loc.hours[0] + toSast(loc.tz);
    const e = loc.hours[1] + toSast(loc.tz);
    const pieces: [number, number][] = this.d.SHIFT_TEAMS
      .map((t: any): [number, number] => [Math.max(s, t.hours[0] + toSast(t.tz)), Math.min(e, t.hours[1] + toSast(t.tz))])
      .filter((p: [number, number]) => p[1] > p[0])
      .sort((x: [number, number], y: [number, number]) => x[0] - y[0]);
    let overlap = 0;
    let end = -Infinity;
    for (const [from, to] of pieces) {
      overlap += Math.max(0, to - Math.max(from, end));
      end = Math.max(end, to);
    }
    const gap = e - s - overlap;
    return { s, e, overlap, gap, cls: overlap === 0 ? 'bad' : gap > 0.01 ? 'warn' : 'ok' };
  }

  /* ---------- Businesses and products ---------- */
  productsOf(owner: string): any[] { return this.d.SYSTEMS.filter((s: any) => s.owner === owner); }
  lineNameOf(id: string): string { return (this.d.SERVICE_LINES.find((l: any) => l.id === id) || { name: id }).name; }

  productHealth(owner: string) {
    const items = this.productsOf(owner);
    return {
      items,
      healthy: items.filter((s) => s.status === 'ok').length,
      cls: items.some((s) => s.status === 'down') ? 'bad' : items.some((s) => s.status !== 'ok') ? 'warn' : 'ok',
    };
  }

  healthTable(owner: string): TableData {
    const label: Record<string, [string, string]> = { ok: ['ok', 'Healthy'], degraded: ['warn', 'Degraded'], down: ['bad', 'Down'] };
    return {
      heads: ['Product', 'Service line', 'Status', 'Uptime (30 days)', 'Response time', 'Note'],
      rows: this.productsOf(owner).map((s) => [{ text: s.name, strong: true }, this.lineNameOf(s.line), pill(...label[s.status]), `${s.uptime}%`, s.latency, s.note]),
      extra: 'wrap-last',
    };
  }

  sumUsage(id: string, f: (u: any) => number): number {
    return this.d.CLIENTS.reduce((s: number, c: any) => s + ((this.d.SERVICE_USAGE[c.id] || {})[id] ? f(this.d.SERVICE_USAGE[c.id][id]) : 0), 0);
  }

  /** The table for one service line's clients. */
  lineTable(id: string): TableData | null {
    const rows = this.d.CLIENTS.map((c: any) => ({ c, s: this.lineStatus(c, id) })).filter((r: any) => r.s.used);
    if (!rows.length) return null;
    const name = (r: any) => this.clientLink(r.c);
    if (id === 'engage') {
      return { heads: ['Client', 'Contacts', 'Service level', 'Abandoned', 'CSAT', 'Resolved by AI', 'Status'],
        rows: rows.map((r: any) => [name(r), num(r.c.contacts), { text: `${r.c.sl}%`, muted: `target ${r.c.slTarget}%` }, `${r.c.abandon}%`, r.c.csat.toFixed(1), `${r.c.containment}%`, pill(r.s.cls, r.s.text)]) };
    }
    if (id === 'communicate') {
      return { heads: ['Client', 'Seats', 'Voice minutes', 'Call quality', 'Status'],
        rows: rows.map((r: any) => [name(r), num(r.s.u.seats), num(r.s.u.minutes), `${r.s.u.mos.toFixed(1)} of 5`, pill(r.s.cls, r.s.text)]) };
    }
    if (id === 'optimize') {
      return { heads: ['Client', 'Calls verified', 'Spoofs stopped', 'Calls recorded', 'Status'],
        rows: rows.map((r: any) => [name(r), num(r.s.u.verified), num(r.s.u.blocked), `${r.s.u.recorded}%`, pill(r.s.cls, r.s.text)]) };
    }
    return { heads: ['Client', 'Channels at peak', 'Numbers', 'Open ports', 'Answer rate', 'Status'],
      rows: rows.map((r: any) => [name(r), { text: `${r.s.u.peak} of ${r.s.u.channels}`, muted: `(${r.s.util.toFixed(0)}%)` }, num(r.s.u.numbers), r.s.u.ports ? pill('warn', String(r.s.u.ports)) : '0', `${r.s.u.asr}%`, pill(r.s.cls, r.s.text)]) };
  }

  /* ---------- Alerts: everything that needs a manager's attention ---------- */
  buildAlerts(): AlertItem[] {
    const d = this.d;
    const out: AlertItem[] = [];
    const add = (sev: string, area: string, who: string, text: string, id?: string) => out.push({ sev, area, who, text, id });

    d.CLIENTS.forEach((c: any) => {
      const gap = c.slTarget - c.sl;
      if (gap > 0) add(gap > this.s.slRiskBand ? 'bad' : 'warn', 'Service level', c.name, `${c.sl}% this month against a ${c.slTarget}% target, with ${c.breaches} breach${c.breaches === 1 ? '' : 'es'} so far.`);
      if (c.abandon > this.s.abandonAlert) add('warn', 'Abandoned contacts', c.name, `${c.abandon}% of contacts were abandoned this month.`);
      const dd = daysTo(c.renewal);
      if (dd >= 0 && dd <= this.s.renewalDays) add('warn', 'Contract renewal', c.name,
        `Contract ends ${fmtDate(c.renewal)}, in ${dd} days. ${gap > 0 ? 'Service level is below target, so expect questions.' : 'Start the renewal talk now.'}`);
    });

    d.SERVICE_LINES.filter((l: any) => l.id !== 'engage').forEach((l: any) => d.CLIENTS.forEach((c: any) => {
      const s = this.lineStatus(c, l.id);
      if (s.used && s.cls !== 'ok') add(s.cls, l.name, c.name, this.lineAlertText(l.id, s));
    }));

    d.CLIENTS.forEach((c: any) => {
      const days = this.supportDays(c);
      const dep = d.DEPLOYMENTS[c.id];
      if (days <= this.s.supportDays) add(days < 0 ? 'bad' : 'warn', 'Support contract', c.name,
        `${dep.support} support ${days < 0 ? 'ended' : 'ends'} on ${fmtDate(dep.supportEnds)}${days >= 0 ? `, in ${days} days` : ''}.`);
      const up = this.upgradeStatus(c.id);
      if (up.risk) add('warn', 'Aheeva 10 upgrade', c.name, `${up.progress}% done. ${up.note}.`);
    });
    d.CLIENTS.forEach((c: any) => {
      const l = d.LOCATIONS[c.id];
      const cv = this.coverage(l);
      if (cv.cls === 'ok') return;
      add(cv.cls, 'Coverage', c.name,
        `Open ${fmtH(l.hours[0])} to ${fmtH(l.hours[1])} in ${l.city}, which is ${fmtH(cv.s)} to ${fmtH(cv.e)} SAST. ` +
        (cv.overlap === 0 ? 'No team is staffed for any of it.' : `${+cv.gap.toFixed(1)} hours a day fall outside the staffed shifts (${this.teamsText()}).`));
    });
    d.DIALIQ.filter((x: any) => x.abandon > this.s.dialAbandonMax).forEach((x: any) =>
      add('bad', 'Dial IQ', d.clientName(x.client), `${x.name} is abandoning ${x.abandon}% of answered calls. Keep it under ${this.s.dialAbandonMax}%.`, x.name));
    d.CLI_POOLS.forEach((p: any) => {
      const share = (p.flagged / p.numbers) * 100;
      if (share > this.s.cliFlaggedMax) add('warn', 'CLI Manager', d.clientName(p.client), `${p.flagged} of ${p.numbers} numbers are flagged as spam-likely (${share.toFixed(0)}%).`);
    });
    Object.entries<any>(d.AUTHENTICALL).forEach(([id, a]) => {
      if (a.success < this.s.authSuccessMin) add('warn', 'AuthentiCall', d.clientName(id), `Only ${a.success}% of verifications succeed, and each takes ${a.ms} ms.`);
    });
    Object.entries<any>(d.TEAMSCALLER).forEach(([id, t]) => {
      if (t.failed > this.s.teamsFailedMax) add('warn', 'TeamsCaller', d.clientName(id), `${t.failed}% of Teams calls failed today.`);
    });
    d.EXODUS_MODELS.filter(this.modelDue).forEach((m: any) =>
      add('warn', 'Exodus AI', m.name, `${m.change < 0 ? `Score is down ${-m.change} points. ` : ''}Last retrained ${-daysTo(m.retrained)} days ago.`));

    d.SYSTEMS.filter((s: any) => s.status !== 'ok').forEach((s: any) =>
      add(s.status === 'down' ? 'bad' : 'warn', 'Systems', s.name, `${s.status === 'down' ? 'Down' : 'Degraded'}. ${s.note || 'Check the Services tab.'}`));

    d.ESCALATIONS.filter((e: any) => e.waitSec > 180).forEach((e: any) =>
      add('bad', 'Escalation', d.clientName(e.client), `${e.id} has waited ${Math.floor(e.waitSec / 60)} min ${e.waitSec % 60} s for a person. ${e.reason}.`, e.id));

    const short = this.wfm.intervals().filter((i) => i.actual !== null && i.loggedIn !== null && i.required !== null && i.loggedIn < i.required).length;
    if (short > 0) add('warn', 'Staffing', 'Today', `${short} past interval${short === 1 ? ' was' : 's were'} short-staffed. See the Intervals tab.`);

    const P = d.PEOPLE;
    if (P.attrition > P.attritionTarget) add('warn', 'People', 'Attrition', `${P.attrition}% annualised against a ${P.attritionTarget}% target.`);
    if (P.absenteeism > P.absenteeismTarget) add('warn', 'People', 'Absenteeism', `${P.absenteeism}% against a ${P.absenteeismTarget}% target.`);

    const flagged = Object.values<any>(d.AI_STATS).reduce((s, a) => s + (a.flaggedNow ?? a.flagged), 0);
    if (flagged > this.s.aiFlaggedMax) add('warn', 'AI quality', 'AI agents', `${flagged} AI answers were flagged today and are waiting for review.`);

    return out.sort((a, b) => (a.sev === b.sev ? 0 : a.sev === 'bad' ? -1 : 1));
  }

}
