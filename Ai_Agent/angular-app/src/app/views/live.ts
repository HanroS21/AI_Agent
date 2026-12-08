import { Component, computed, inject, signal } from '@angular/core';
import { DataService } from '../core/data.service';
import { RankItem, kpi } from '../core/models';
import { avg, mmss } from '../core/util';
import { Bar } from '../shared/bar';
import { Kpi } from '../shared/kpi';
import { RankList } from '../shared/rank-list';

const W = 820, H = 360, L = 48, R = 100, T = 16, B = 38;

@Component({
  selector: 'app-live',
  imports: [Kpi, RankList, Bar],
  template: `
  <section id="view-live" data-company="aheeva" aria-label="Live supervisor view">
    <div class="kpis">@for (k of vm().kpis; track k.label) { <div appKpi [item]="k"></div> }</div>

    <div class="grid live">
      <div class="panel">
        <h2>Escalations waiting for a person</h2>
        <p class="sub">AI agents hand these over. Longest wait first.</p>
        <ul class="esc" id="escalations">
          @for (e of vm().escalations; track e.id) {
            <li [class.long]="e.waitSec > 180">
              <span><strong>{{ e.client }}</strong> · {{ e.channel }} · {{ e.skill }}</span>
              <span class="wait">{{ mmss(e.waitSec) }}</span>
              <small>{{ e.id }} · From {{ e.from }}: {{ e.reason }}</small>
            </li>
          } @empty {
            <li class="esc-none"><span class="esc-empty">No escalations are waiting.</span></li>
          }
        </ul>
      </div>
      <div class="panel">
        <h2>Contacts by channel</h2>
        <p class="sub">Today, across all clients.</p>
        <ul id="channels" appRank [items]="vm().channels"></ul>
      </div>
    </div>

    <div class="panel block">
      <h2>Queues by client</h2>
      <p class="sub">Waiting contacts and today's service level for each client.</p>
      <div class="qhead" aria-hidden="true"><span>Client</span><span>Waiting</span><span>Longest wait</span><span>Service level</span><span>Staffed</span></div>
      <ul class="qlist" id="queues">
        @for (q of vm().queues; track q.name) {
          <li>
            <span><strong>{{ q.name }}</strong><br><small class="muted">Target {{ q.target }}%</small></span>
            <span>{{ q.waiting }}</span>
            <span>{{ q.longest }}</span>
            <span class="sl-bar"><span class="sl-track"><i [appBar]="q.sl" [style.background]="q.color"></i></span><span>{{ q.sl }}%</span></span>
            <span>{{ q.staffed }}</span>
          </li>
        }
      </ul>
    </div>

    <div class="grid bottom-2">
      <div class="panel">
        <h2>Contacts per day</h2>
        <p class="sub">Last 14 days. Choose agents to compare.</p>
        <div class="chips" role="group" aria-label="Choose agents to chart">
          @for (a of agents(); track a.id) {
            <button type="button" class="chip" [attr.aria-pressed]="pick().includes(a.id)" (click)="toggle(a.id)"><i [style.background]="a.color"></i>{{ a.name }}</button>
          }
        </div>
        <svg class="chart" width="820" height="360" viewBox="0 0 820 360" role="img" aria-label="Line chart of daily contacts per agent">
          @for (g of line().grid; track g.v) {
            <line class="grid-line" [attr.x1]="48" [attr.x2]="720" [attr.y1]="g.y" [attr.y2]="g.y" />
            <text [attr.x]="38" [attr.y]="g.y + 4" text-anchor="end">{{ g.v }}</text>
          }
          <line class="axis" [attr.x1]="48" [attr.x2]="720" [attr.y1]="322" [attr.y2]="322" />
          @for (x of line().xlabels; track x.t) { <text [attr.x]="x.x" [attr.y]="348" text-anchor="middle">{{ x.t }}</text> }
          @for (s of line().series; track s.name) {
            <path class="line" [attr.d]="s.d" [attr.stroke]="s.color" [attr.stroke-dasharray]="s.dashed ? '6 4' : null" />
            @for (p of s.pts; track $index) {
              <circle class="pt" [attr.cx]="p.x" [attr.cy]="p.y" r="4" [attr.fill]="s.color"><title>{{ p.title }}</title></circle>
            }
            <text class="end-label" [attr.x]="s.end.x" [attr.y]="s.end.y" [style.fill]="s.color">{{ s.name }}</text>
          }
          @if (!line().series.length) { <text [attr.x]="410" [attr.y]="180" text-anchor="middle">Choose at least one agent above.</text> }
        </svg>
      </div>
      <div class="panel">
        <h2>Share of contacts</h2>
        <p class="sub">Contacts handled by each agent over 14 days.</p>
        <div class="donut-wrap">
          <svg class="donut" width="200" height="200" viewBox="0 0 200 200" role="img" aria-label="Donut chart of share of contacts handled">
            @for (a of donut().arcs; track a.name) {
              <circle class="seg-arc" cx="100" cy="100" r="74" [attr.stroke]="a.color" stroke-width="22" [attr.stroke-dasharray]="a.dash" [attr.stroke-dashoffset]="a.offset" transform="rotate(-90 100 100)"><title>{{ a.title }}</title></circle>
            }
            <text class="center-num" x="100" y="104" text-anchor="middle">{{ donut().total }}</text>
            <text class="center-lbl" x="100" y="124" text-anchor="middle">contacts</text>
          </svg>
          <ul class="legend">
            @for (a of donut().arcs; track a.name) { <li><i [style.background]="a.color"></i><span>{{ a.name }}</span><b>{{ a.pct }}%</b></li> }
          </ul>
        </div>
      </div>
    </div>
  </section>`,
})
export class Live {
  private data = inject(DataService);
  protected readonly mmss = mmss;
  readonly agents = computed<any[]>(() => {
    this.data.version();
    return this.data.d.AGENTS;
  });

  /** The agents drawn on the line chart. */
  readonly pick = signal<string[]>(this.defaultPick());

  /** Four people to start with, so the lines are on a similar scale. Those working right now come first. */
  private defaultPick(): string[] {
    const people: any[] = (this.data.d.AGENTS as any[]).filter((a) => a.type === 'human');
    const working = people.filter((a) => a.status === 'handling' || a.status === 'available');
    return [...working, ...people.filter((a) => !working.includes(a))].slice(0, 4).map((a) => a.id);
  }

  toggle(id: string) {
    this.pick.update((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }

  readonly vm = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    const d = this.data.d;
    const A: any[] = d.AGENTS;
    const ai = A.filter((a) => a.type === 'ai');
    const serviceLevel = Math.round(avg(d.QUEUES.map((q: any) => q.sl)));
    const kpis = [
      kpi('Service level', serviceLevel, '%'),
      kpi('Escalations waiting', d.ESCALATIONS.length, '', '', d.ESCALATIONS.length > 2),
      kpi('Average handle time', avg(A.map((a) => a.aht)).toFixed(1), 'min'),
      kpi('First-contact resolution', Math.round(avg(A.map((a) => a.fcr))), '%'),
      kpi('AI containment', Math.round(avg(ai.map((a) => a.containment))), '%'),
    ];
    const escalations = [...d.ESCALATIONS].sort((a: any, b: any) => b.waitSec - a.waitSec).map((e: any) => ({ ...e, client: d.clientName(e.client) }));

    const max = Math.max(...d.CHANNELS.map((c: any) => c.n));
    const total = d.CHANNELS.reduce((s: number, c: any) => s + c.n, 0);
    const cols = ['#F15519', '#6AA10A', '#C2500A', '#8CC63F'];
    const channels: RankItem[] = d.CHANNELS.map((c: any, i: number) => ({
      name: c.name, w: (c.n / max) * 100, color: cols[i % cols.length], val: c.n.toLocaleString(), valSub: `${Math.round((c.n / total) * 100)}% of contacts`,
    }));

    const queues = d.QUEUES.map((q: any) => {
      const client = d.CLIENTS.find((c: any) => c.id === q.client);
      const staffed = A.filter((a) => a.clients.includes(q.client) && (a.status === 'handling' || a.status === 'available')).length;
      const color = q.sl >= client.slTarget ? 'var(--lime)' : q.sl >= client.slTarget - 5 ? 'var(--amber)' : 'var(--red)';
      return { name: client.name, target: client.slTarget, waiting: q.waiting, longest: q.waiting ? mmss(q.longestSec) : '—', sl: q.sl, color, staffed };
    });
    return { kpis, escalations, channels, queues };
  });

  /** The line chart: contacts per day for the chosen agents. */
  readonly line = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    const DAYS: number = this.data.d.DAYS;
    const picked = this.agents().filter((a) => this.pick().includes(a.id));
    const peak = Math.max(4, ...picked.flatMap((a) => a.history));
    const max = Math.ceil(peak / 4) * 4;
    const x = (i: number) => L + (i * (W - L - R)) / (DAYS - 1);
    const y = (v: number) => H - B - (v / max) * (H - T - B);
    // The last day is today, so the labels follow the real date.
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (DAYS - 1));
    const dayLabel = (i: number) => {
      const dt = new Date(start);
      dt.setDate(start.getDate() + i);
      return `${dt.getDate()} ${dt.toLocaleDateString('en-GB', { month: 'short' })}`;
    };
    const grid = [0, 1, 2, 3, 4].map((k) => ({ v: (max / 4) * k, y: y((max / 4) * k) }));
    const xlabels = Array.from({ length: DAYS }, (_, i) => i).filter((i) => i % 2 === 0 || i === DAYS - 1).map((i) => ({ x: x(i), t: dayLabel(i) }));
    const series = picked.map((a) => {
      const pts = a.history.map((v: number, i: number) => ({ x: x(i), y: y(v), title: `${a.name}, ${dayLabel(i)}: ${v} contacts` }));
      const d = pts.map((p: any, i: number) => (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' ');
      const last = pts[pts.length - 1];
      return { name: a.name, color: a.color, dashed: a.type === 'ai', d, pts, end: { x: last.x + 10, y: last.y + 4 } };
    });
    return { grid, xlabels, series };
  });

  /** The donut: share of contacts by agent. */
  readonly donut = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    const r = 74;
    const C = 2 * Math.PI * r;
    // Show the seven busiest agents and group the rest, so the donut and legend stay readable.
    const sorted = [...this.agents()].sort((a, b) => b.total - a.total);
    const rest = sorted.slice(7);
    const list = rest.length
      ? [...sorted.slice(0, 7), { name: 'Other agents', total: rest.reduce((s, a) => s + a.total, 0), color: '#8A8F7A' }]
      : sorted;
    const total = list.reduce((s, a) => s + a.total, 0) || 1; // avoid dividing by zero when there are no contacts
    let offset = 0;
    const arcs = list.map((a) => {
      const frac = a.total / total;
      const len = frac * C;
      const arc = { name: a.name, color: a.color, dash: `${Math.max(0, len - 1.5)} ${C}`, offset: -offset, pct: Math.round(frac * 100), title: `${a.name}: ${a.total} contacts (${Math.round(frac * 100)}%)` };
      offset += len;
      return arc;
    });
    return { arcs, total };
  });
}
