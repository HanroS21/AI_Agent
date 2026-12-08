import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AlertsService, AlertState } from '../core/alerts.service';
import { AuthService } from '../core/auth.service';
import { ClockService } from '../core/clock.service';
import { DataService } from '../core/data.service';
import { Calc, ALERT_GO, COL, STATUS_TEXT, worst } from '../core/calc';
import { NAV_LOOKUP } from '../core/nav';
import { WfmService } from '../core/wfm.service';
import { AlertItem, RankItem, TableData, kpi, trendOf } from '../core/models';
import { fmtDate, fmtPct, num, timeIn } from '../core/util';
import { CoLogo } from '../shared/co-logo';
import { DataTable } from '../shared/data-table';
import { Icon } from '../shared/icon';
import { Kpi } from '../shared/kpi';
import { Pill } from '../shared/pill';
import { RankList } from '../shared/rank-list';

@Component({
  selector: 'app-overview',
  imports: [Kpi, DataTable, RankList, Icon, CoLogo, Pill],
  template: `
  <section id="view-overview" data-company="exahtech" aria-label="Management overview">
    <div class="hero">
      <div class="hero-box">
        <p class="hero-eyebrow">Operations overview · Johannesburg</p>
        <h2>{{ vm().heading }}</h2>
        <p class="hero-sub">{{ vm().sub }}</p>
      </div>
      <ul class="hero-chips">
        @for (c of vm().chips; track c[1]) { <li><b>{{ c[0] }}</b><span>{{ c[1] }}</span></li> }
      </ul>
    </div>
    <div class="kpis wide six">@for (k of vm().kpis; track k.label) { <div appKpi [item]="k"></div> }</div>

    <h2 class="section-title">The three businesses</h2>
    <div class="lines three">
      @for (c of vm().companies; track c.company) {
        <article class="line-card" [attr.data-company]="c.company">
          <header class="co-head"><h3><app-co-logo [company]="c.logo" size="md" /></h3><p>{{ c.about }}</p></header>
          <div class="lc-big"><b>{{ c.big }}</b><span>{{ c.bigLabel }}</span></div>
          <dl class="lc-stats">@for (s of c.stats; track s[0]) { <div><dt>{{ s[0] }}</dt><dd>{{ s[1] }}</dd></div> }</dl>
          <footer class="col">
            <div class="lc-foot-row"><span appPill [cls]="c.cls" [text]="statusText[c.cls]"></span><span>{{ c.healthText }}</span></div>
            <button type="button" class="btn ghost go" (click)="go(c.go)">Open <app-co-logo [company]="c.logo" size="xs" /></button>
          </footer>
        </article>
      }
    </div>

    <h2 class="section-title">Service lines</h2>
    <div class="lines four">
      @for (l of vm().lines; track l.id) {
        <article class="line-card" [attr.data-line]="l.id">
          <header><span class="ico"><app-icon [name]="l.id" /></span><div><h3>{{ l.name }}</h3><p>{{ l.about }}</p></div></header>
          <div class="lc-big"><b>{{ l.s.big }}</b><span>{{ l.s.bigLabel }}</span></div>
          <dl class="lc-stats">@for (s of l.s.stats; track s[0]) { <div><dt>{{ s[0] }}</dt><dd>{{ s[1] }}</dd></div> }</dl>
          <footer><span appPill [cls]="l.s.cls" [text]="statusText[l.s.cls]"></span><span>{{ l.s.healthy }} of {{ l.s.total }} products healthy</span></footer>
        </article>
      }
    </div>

    <div class="grid live">
      <div class="panel">
        <h2>Needs attention</h2>
        <p class="sub">Collected from every service line and team. Most urgent first.</p>
        <ul class="esc" id="ovAlerts" tabindex="0" aria-label="Needs attention list">
          @for (a of shown(); track key(a)) {
            <li [class.long]="a.sev === 'bad'">
              <span><strong>{{ a.area }}</strong> · {{ a.who }}</span>
              <span class="wait txt">{{ a.sev === 'bad' ? 'Act now' : 'Watch' }}</span>
              <small>{{ a.text }}</small>
              <div class="alert-actions">
                @if (goFor(a.area); as g) { <button type="button" class="link-go" (click)="go(g)">Open {{ label(g) }}</button> }
                @if (auth.canManage()) {
                  <button type="button" class="link-go" (click)="mark(a)">Mark handled</button>
                  <select class="snooze" [attr.aria-label]="'Snooze ' + a.area + ' for ' + a.who" (change)="snooze(a, $event)">
                    <option value="">Snooze…</option>
                    <option value="1h">1 hour</option>
                    <option value="4h">4 hours</option>
                    <option value="tomorrow">Until tomorrow 08:00</option>
                    <option value="week">1 week</option>
                  </select>
                }
              </div>
            </li>
          } @empty {
            <li class="esc-none"><span class="esc-empty">Nothing needs attention right now.</span></li>
          }
          @if (vm().active.length > 8) {
            <li class="esc-none"><button type="button" class="link-go" id="alertsMore" [attr.aria-expanded]="expanded()" (click)="expanded.set(!expanded())">{{ expanded() ? 'Show fewer' : 'Show all ' + vm().active.length }}</button></li>
          }
        </ul>
        @if (alertsSvc.error()) { <p class="msg error" role="alert">{{ alertsSvc.error() }}</p> }
        @if (vm().resolved.length) {
          <button type="button" class="link-go resolved-toggle" id="resolvedToggle" [attr.aria-expanded]="showResolved()" (click)="showResolved.set(!showResolved())">
            {{ showResolved() ? 'Hide' : 'Show' }} {{ vm().resolved.length }} handled or snoozed
          </button>
          @if (showResolved()) {
            <ul class="esc resolved" aria-label="Handled and snoozed alerts">
              @for (r of vm().resolved; track key(r.alert)) {
                <li>
                  <span><strong>{{ r.alert.area }}</strong> · {{ r.alert.who }}</span>
                  <span class="wait txt">{{ r.state.status === 'handled' ? 'Handled' : 'Snoozed' }}</span>
                  <small>{{ stateText(r.state) }}</small>
                  @if (auth.canManage()) { <div class="alert-actions"><button type="button" class="link-go" (click)="reopen(r.alert)">Reopen</button></div> }
                </li>
              }
            </ul>
          }
        }
      </div>
      <div class="panel">
        <h2>Who handled the work</h2>
        <p class="sub">All client contacts this month.</p>
        <ul appRank [items]="vm().work"></ul>
      </div>
    </div>

    <div class="panel block">
      <h2>Clients by service line</h2>
      <p class="sub">Which services each client uses, and how each one is performing for them.</p>
      <div appTable [data]="vm().matrix"></div>
    </div>

    <h2 class="section-title">Regions</h2>
    <div class="kpis wide five">@for (k of vm().regions; track k.label) { <div appKpi [item]="k"></div> }</div>
  </section>`,
})
export class Overview {
  private data = inject(DataService);
  private calc = inject(Calc);
  private clock = inject(ClockService);
  private wfm = inject(WfmService);
  private router = inject(Router);
  readonly alertsSvc = inject(AlertsService);
  readonly auth = inject(AuthService);

  readonly statusText = STATUS_TEXT;
  readonly expanded = signal(false);
  readonly showResolved = signal(false);

  readonly vm = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    this.clock.tick();
    this.wfm.intervals();
    const d = this.data.d;
    const C: any[] = d.CLIENTS;
    const t = this.calc.totals();
    const all = this.calc.buildAlerts();
    this.alertsSvc.states(); // redraw when somebody snoozes or handles an alert
    const active = all.filter((a) => !this.alertsSvc.stateOf(a));
    const resolved = all.flatMap((alert) => { const state = this.alertsSvc.stateOf(alert); return state ? [{ alert, state }] : []; });
    const urgent = active.filter((a) => a.sev === 'bad').length;
    const prev = this.calc.totalsPrev();
    const meeting = C.filter((c) => c.sl >= c.slTarget).length;
    const hour = Number(timeIn(d.TIMEZONE).slice(0, 2)); // Johannesburg time, not the viewer's clock
    const part = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
    const live = C.filter((c) => d.UPGRADES[c.id].state === 'live').length;
    const aiAgents = d.AGENTS.filter((a: any) => a.type === 'ai').length;

    const heading = `Good ${part}. ${urgent ? `${urgent} urgent item${urgent === 1 ? ' needs' : 's need'} action` : 'Nothing urgent right now'}.`;
    const sub = `${active.length - urgent} more to keep an eye on across ${d.SERVICE_LINES.length} service lines and ${C.length} clients.`;

    const kpis = [
      kpi('Clients meeting target', meeting, `of ${C.length}`, 'Service level against contract', meeting < C.length, trendOf(meeting, prev.meeting, 'up', '', 0)),
      kpi('Live on Aheeva 10', live, `of ${C.length}`, 'Clients on the current platform'),
      kpi('Abandoned contacts', t.abandon.toFixed(1), '%', 'Customers who gave up waiting', t.abandon > this.calc.s.abandonAlert, trendOf(t.abandon, prev.abandon, 'down')),
      kpi('Customer satisfaction', t.csat.toFixed(1), '/ 5', 'Weighted by contacts', false, trendOf(t.csat, prev.csat, 'up', '', 2)),
      kpi('AI containment', t.containment.toFixed(0), '%', 'Resolved with no person', false, trendOf(t.containment, prev.containment, 'up')),
      kpi('Needs attention', active.length, '', `${urgent} urgent${resolved.length ? ` · ${resolved.length} handled or snoozed` : ''}`, urgent > 0),
    ];

    const work: RankItem[] = [
      { name: 'Resolved by AI agents', sub: 'No person needed', w: (t.ai / t.contacts) * 100, color: COL.orange, val: num(t.ai), valSub: `${fmtPct((t.ai / t.contacts) * 100)} of contacts` },
      { name: 'Handled by people', sub: 'Including AI handovers', w: (t.human / t.contacts) * 100, color: COL.lime, val: num(t.human), valSub: `${fmtPct((t.human / t.contacts) * 100)} of contacts` },
    ];

    const matrix: TableData = {
      heads: ['Client', ...d.SERVICE_LINES.map((l: any) => l.name), 'Renewal'],
      rows: C.map((c) => [this.calc.clientLink(c, c.sector), ...d.SERVICE_LINES.map((l: any) => this.calc.matrixCell(c, l.id)), fmtDate(c.renewal)]),
    };

    const lines = d.SERVICE_LINES.map((l: any) => ({ ...l, s: this.calc.lineSummary(l.id) }));

    // Regions
    const totalContacts = C.reduce((s, c) => s + c.contacts, 0);
    const regions = d.REGIONS.map((r: string) => {
      const cs = C.filter((c) => d.LOCATIONS[c.id].region === r);
      if (!cs.length) return kpi(r, 0, 'clients', 'No clients yet');
      const cities = [...new Map<string, string>(cs.map((c) => [d.LOCATIONS[c.id].city, d.LOCATIONS[c.id].tz] as [string, string])).entries()];
      const share = (cs.reduce((s, c) => s + c.contacts, 0) / totalContacts) * 100;
      return kpi(r, cs.length, cs.length === 1 ? 'client' : 'clients',
        `${fmtPct(share)} of contacts · ${cities.map(([city, tz]) => `${city} ${timeIn(tz)}`).join(', ')}`,
        worst(cs.map((c) => this.calc.clientOverall(c).cls)) !== 'ok');
    });

    return { heading, sub, chips: [[C.length, 'clients'], [d.AGENTS.length, `agents, ${aiAgents} AI`], [num(t.contacts), 'contacts this month']], kpis, work, matrix, lines, regions, active, resolved, companies: this.companyCards(t, live) };
  });

  readonly shown = computed(() => (this.expanded() ? this.vm().active : this.vm().active.slice(0, 8)));

  key(a: Pick<AlertItem, 'area' | 'who' | 'id'>) { return this.alertsSvc.key(a); }

  mark(a: AlertItem) { return this.alertsSvc.act(a, 'handled'); }
  reopen(a: AlertItem) { return this.alertsSvc.act(a, 'reopen'); }

  async snooze(a: AlertItem, e: Event) {
    const select = e.target as HTMLSelectElement;
    const choice = select.value;
    select.value = '';
    if (!choice) return;
    const until = new Date();
    if (choice === '1h') until.setHours(until.getHours() + 1);
    else if (choice === '4h') until.setHours(until.getHours() + 4);
    else if (choice === 'week') until.setDate(until.getDate() + 7);
    else { until.setDate(until.getDate() + 1); until.setHours(8, 0, 0, 0); }
    await this.alertsSvc.act(a, 'snooze', until);
  }

  stateText(s: AlertState): string {
    const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
    return s.status === 'handled' ? `Marked handled by ${s.byName ?? 'someone'}, ${when(s.at)}` : `Snoozed by ${s.byName ?? 'someone'} until ${when(s.until)}`;
  }

  private companyCards(t: any, live: number) {
    const d = this.data.d;
    const C: any[] = d.CLIENTS;
    const ah = this.calc.productHealth('aheeva');
    const bt = this.calc.productHealth('bulltech');
    const lineCls = (ids: string[]) => ids.flatMap((id) => C.map((c) => this.calc.lineStatus(c, id)).filter((s) => s.used).map((s) => s.cls));
    const peak = this.calc.sumUsage('connect', (u) => u.peak);
    const cap = this.calc.sumUsage('connect', (u) => u.channels);
    const due = d.EXODUS_MODELS.filter(this.calc.modelDue).length;
    const rate = (d.EXODUS_TODAY.accepted / d.EXODUS_TODAY.suggestions) * 100;
    return [
      { company: 'aheeva', logo: 'aheeva', about: d.COMPANIES.aheeva.about, big: `${live} of ${C.length}`, bigLabel: 'clients live on Aheeva 10',
        stats: [['Contacts', num(t.contacts)], ['Resolved by AI', fmtPct(t.containment)], ['AI agents', d.AGENTS.filter((a: any) => a.type === 'ai').length]] as [string, string | number][],
        cls: worst([ah.cls, ...lineCls(['engage'])]), healthText: `${ah.healthy} of ${ah.items.length} products healthy`, go: 'aheeva' },
      { company: 'bulltech', logo: 'bulltech', about: d.COMPANIES.bulltech.about, big: fmtPct(cap ? (peak / cap) * 100 : 0), bigLabel: 'of channels used at peak',
        stats: [['Seats', num(this.calc.sumUsage('communicate', (u) => u.seats))], ['Spoofs stopped', num(this.calc.sumUsage('optimize', (u) => u.blocked))], ['Numbers', num(this.calc.sumUsage('connect', (u) => u.numbers))]] as [string, string | number][],
        cls: worst([bt.cls, ...lineCls(['communicate', 'connect'])]), healthText: `${bt.healthy} of ${bt.items.length} products healthy`, go: 'bulltech' },
      { company: 'exahtech', logo: 'exodus', about: 'AI that predicts behaviour and recommends the next best action', big: fmtPct(rate), bigLabel: 'of next best actions accepted',
        stats: [['Models', d.EXODUS_MODELS.length], ['Need retraining', due], ['Suggestions today', num(d.EXODUS_TODAY.suggestionsNow ?? d.EXODUS_TODAY.suggestions)]] as [string, string | number][],
        cls: due ? 'warn' : 'ok', healthText: `${d.EXODUS_MODELS.length - due} of ${d.EXODUS_MODELS.length} models healthy`, go: 'exodus' },
    ];
  }

  goFor(area: string) { return ALERT_GO[area]; }
  label(view: string) { return NAV_LOOKUP[view].label; }
  go(view: string) { this.router.navigateByUrl('/' + view); }
}
