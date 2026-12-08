import { Component, DestroyRef, computed, effect, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { Calc, COL, STATUS_TEXT } from '../core/calc';
import { ClockService } from '../core/clock.service';
import { DataService } from '../core/data.service';
import { AlertItem, TableData, kpi, pill, strong, trendOf } from '../core/models';
import { PageService } from '../core/page.service';
import { dayText, daysTo, fmtDate, fmtH, mmss, nb, num, timeIn, tzLabel } from '../core/util';
import { WfmService } from '../core/wfm.service';
import { DataTable } from '../shared/data-table';
import { Kpi } from '../shared/kpi';
import { Pill } from '../shared/pill';
import { TrendChart } from '../shared/trend-chart';

@Component({
  selector: 'app-client-detail',
  imports: [Kpi, DataTable, Pill, TrendChart],
  template: `
  @if (vm(); as v) {
  <section id="view-client" data-company="exahtech" [attr.aria-label]="v.name">
    <a class="back-link" href="#/clients">← All clients</a>

    <div class="panel client-head">
      <div>
        <h2>{{ v.name }}</h2>
        <p class="sub">{{ v.sector }} · {{ v.place }}</p>
      </div>
      <div class="client-pills">
        <span appPill [cls]="v.overall.cls" [text]="v.overall.text"></span>
        <span appPill [cls]="v.renewalCls" [text]="v.renewalText"></span>
      </div>
    </div>

    <div class="kpis wide six">@for (k of v.kpis; track k.label) { <div appKpi [item]="k"></div> }</div>

    <div class="grid bottom-2">
      <div class="panel">
        <h2>Service level, last 14 days</h2>
        <p class="sub">Daily service level against the contract target.</p>
        <app-trend-chart [values]="v.trend.sl" [labels]="v.trend.labels" [target]="v.target" unit="%" [decimals]="0" color="#F15519" ariaLabel="Service level per day against target" />
      </div>
      <div class="panel">
        <h2>Contacts per day</h2>
        <p class="sub">All channels. Today is the contacts so far.</p>
        <app-trend-chart [values]="v.trend.contacts" [labels]="v.trend.labels" [decimals]="0" color="#6AA10A" ariaLabel="Contacts per day" />
      </div>
    </div>

    <div class="panel block">
      <h2>Open items</h2>
      <p class="sub">Incidents, escalations waiting for a person, and alerts for this client.</p>
      @if (v.items.rows.length) { <div appTable [data]="v.items"></div> } @else { <p class="esc-empty">Nothing is open for this client.</p> }
    </div>

    <div class="grid bottom-2">
      <div class="panel">
        <h2>Services</h2>
        <p class="sub">How each service line is performing for this client.</p>
        <div appTable [data]="v.services"></div>
      </div>
      <div class="panel">
        <h2>Contract and support</h2>
        <p class="sub">Dates, hosting and where they are.</p>
        <div appTable [data]="v.contract"></div>
      </div>
    </div>
  </section>
  }`,
})
export class ClientDetail {
  /** The client's id, from the address: #/clients/KOP */
  readonly id = input<string>();

  private data = inject(DataService);
  private calc = inject(Calc);
  private clock = inject(ClockService);
  private wfm = inject(WfmService);
  private page = inject(PageService);
  private router = inject(Router);

  readonly client = computed(() => {
    this.data.version();
    return (this.data.d.CLIENTS as any[]).find((c) => c.id === this.id());
  });

  constructor() {
    effect(() => {
      const c = this.client();
      if (!c) { this.router.navigateByUrl('/clients'); return; }
      this.page.title.set(c.name);
    });
    inject(DestroyRef).onDestroy(() => this.page.title.set(''));
  }

  readonly vm = computed(() => {
    const c = this.client();
    if (!c) return null;
    this.clock.tick();
    this.wfm.intervals();
    const d = this.data.d;
    const loc = d.LOCATIONS[c.id];
    const dep = d.DEPLOYMENTS[c.id];
    const up = this.calc.upgradeStatus(c.id);
    const cv = this.calc.coverage(loc);
    const overall = this.calc.clientOverall(c);
    const renewalDays = daysTo(c.renewal);
    const supportDays = this.calc.supportDays(c);

    const kpis = [
      kpi('Contacts this month', num(c.contacts), '', `${num(c.humanContacts)} handled by people`, false, trendOf(c.contacts, c.contactsPrev, 'up', '%', 1, true)),
      kpi('Service level', c.sl, '%', `Target ${c.slTarget}%`, c.sl < c.slTarget, trendOf(c.sl, c.slPrev, 'up')),
      kpi('Abandoned contacts', c.abandon.toFixed(1), '%', 'Customers who gave up waiting', c.abandon > this.calc.s.abandonAlert, trendOf(c.abandon, c.abandonPrev, 'down')),
      kpi('Customer satisfaction', c.csat.toFixed(1), '/ 5', 'This month', false, trendOf(c.csat, c.csatPrev, 'up', '', 2)),
      kpi('Resolved by AI', c.containment, '%', `${num(c.aiContacts)} contacts`, false, trendOf(c.containment, c.containmentPrev, 'up')),
      kpi('SLA breaches', c.breaches, '', 'This month', c.breaches > 2),
    ];

    const services: TableData = {
      heads: ['Service', 'Status', 'Detail'],
      rows: d.SERVICE_LINES.map((l: any) => {
        const s = this.calc.lineStatus(c, l.id);
        return s.used ? [strong(l.name), pill(s.cls, s.text), `${s.value} · ${s.detail}`] : [strong(l.name), { muted: 'Not used' }, ''];
      }),
    };

    // Everything open for this client in one list
    const rows: any[][] = [];
    (d.INCIDENTS as any[]).filter((i) => i.client === c.name).forEach((i) =>
      rows.push(['Incident', { text: `${i.id} · ${i.title}`, sub: `Opened ${i.opened}` }, i.status === 'Resolved' ? pill('ok', 'Resolved') : pill(i.sev, i.status)]));
    (d.ESCALATIONS as any[]).filter((e) => e.client === c.id).forEach((e) =>
      rows.push(['Escalation', { text: `${e.id} · ${e.reason}`, sub: `${e.channel} · ${e.skill} · from ${e.from}` }, pill(e.waitSec > 180 ? 'bad' : 'warn', `Waiting ${mmss(e.waitSec)}`)]));
    this.calc.buildAlerts().filter((a: AlertItem) => a.who === c.name && a.area !== 'Escalation').forEach((a: AlertItem) =>
      rows.push(['Alert', { text: a.area, sub: a.text }, pill(a.sev, a.sev === 'bad' ? 'Act now' : 'Watch')]));
    rows.sort((x, y) => Number(y[2].pill?.[0] === 'bad') - Number(x[2].pill?.[0] === 'bad'));
    const items: TableData = { heads: ['Type', 'Details', 'Status'], rows };

    const contract: TableData = {
      heads: ['', ''],
      rows: [
        ['Contract ends', { text: fmtDate(c.renewal), pill: renewalDays <= this.calc.s.renewalDays ? ['warn', `${renewalDays} days`] : ['plain', `${renewalDays} days`] }],
        ['Support', { text: `${dep.support}`, muted: supportDays < 0 ? `ended ${fmtDate(dep.supportEnds)}` : `until ${fmtDate(dep.supportEnds)} (${supportDays} days)` }],
        ['Hosting', dep.hosting],
        ['Connects with', dep.links.join(', ')],
        ['Modules', { tags: dep.modules.map((m: string) => ({ text: m })) }],
        ['Aheeva 10', { text: up.text, muted: up.note, pill: [up.cls, `${up.progress}%`] }],
        ['Local time', { text: timeIn(loc.tz), muted: `${tzLabel(loc.tz)} · ${loc.city}` }],
        ['Open hours', { text: nb(`${fmtH(loc.hours[0])} to ${fmtH(loc.hours[1])}`), sub: `${dayText(loc.days)} · ${this.calc.isOpenNow(loc) ? 'open now' : 'closed now'}` }],
        ['Shift cover', cv.cls === 'ok' ? pill('ok', 'Fully covered') : cv.cls === 'warn' ? pill('warn', `${+cv.gap.toFixed(1)} h not covered`) : pill('bad', 'Not covered')],
      ],
      extra: 'kv',
    };

    return {
      name: c.name, sector: c.sector, place: `${loc.city}, ${loc.country}`,
      overall, kpis, services, items, contract,
      target: c.slTarget as number,
      trend: d.CLIENT_TRENDS[c.id],
      renewalCls: renewalDays <= this.calc.s.renewalDays ? 'warn' : 'plain',
      renewalText: `Contract ends ${fmtDate(c.renewal)}`,
    };
  });

  readonly statusText = STATUS_TEXT;
  readonly col = COL;
}
