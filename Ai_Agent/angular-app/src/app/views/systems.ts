import { Component, computed, inject } from '@angular/core';
import { Calc } from '../core/calc';
import { DataService } from '../core/data.service';
import { TableData, kpi, pill, strong } from '../core/models';
import { avg } from '../core/util';
import { DataTable } from '../shared/data-table';
import { Kpi } from '../shared/kpi';

@Component({
  selector: 'app-systems',
  imports: [Kpi, DataTable],
  template: `
  <section id="view-systems" data-company="exahtech" aria-label="Platform health and incidents">
    <div class="kpis wide">@for (k of vm().lines; track k.label) { <div appKpi [item]="k"></div> }</div>
    <div class="kpis wide">@for (k of vm().kpis; track k.label) { <div appKpi [item]="k"></div> }</div>
    <div class="panel block">
      <h2>Every product</h2>
      <p class="sub">All products your clients depend on, with the business each one belongs to.</p>
      <div appTable [data]="vm().table"></div>
    </div>
    <div class="panel block">
      <h2>Incidents</h2>
      <p class="sub">Open incidents first.</p>
      <ul class="esc">
        @for (i of vm().incidents; track i.id) {
          <li [class.long]="i.sev === 'bad' && i.status !== 'Resolved'">
            <span><strong>{{ i.id }}</strong> · {{ i.title }}</span>
            <span class="wait txt">{{ i.status }}</span>
            <small>{{ i.client }} · opened {{ i.opened }}</small>
          </li>
        }
      </ul>
    </div>
  </section>`,
})
export class Systems {
  private data = inject(DataService);
  private calc = inject(Calc);

  readonly vm = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    const d = this.data.d;
    const S: any[] = d.SYSTEMS;
    const ok = S.filter((s) => s.status === 'ok').length;
    const open = d.INCIDENTS.filter((i: any) => i.status !== 'Resolved');
    const kpis = [
      kpi('Systems healthy', ok, `of ${S.length}`, 'Channels and integrations', ok < S.length),
      kpi('Open incidents', open.length, '', `${open.filter((i: any) => i.sev === 'bad').length} serious`, open.some((i: any) => i.sev === 'bad')),
      kpi('Average uptime', avg(S.map((s) => s.uptime)).toFixed(2), '%', 'Last 30 days'),
      kpi('AI answer time', avg(Object.values<any>(d.AI_STATS).map((s) => s.latency)).toFixed(1), 's', 'Across AI agents'),
    ];
    // One tile per ExAhTech service line, showing how many of its products are healthy.
    const lines = d.SERVICE_LINES.map((l: any) => {
      const items = S.filter((s) => s.line === l.id);
      const healthy = items.filter((s) => s.status === 'ok').length;
      return kpi(l.name, healthy, `of ${items.length} healthy`, l.about, healthy < items.length);
    });
    const label: Record<string, [string, string]> = { ok: ['ok', 'Healthy'], degraded: ['warn', 'Degraded'], down: ['bad', 'Down'] };
    const table: TableData = {
      heads: ['Product', 'Business', 'Service line', 'Status', 'Uptime (30 days)', 'Response time', 'Note'],
      rows: S.map((s) => [strong(s.name), { logo: s.owner }, this.calc.lineNameOf(s.line), pill(...label[s.status]), `${s.uptime}%`, s.latency, s.note]),
      extra: 'wrap-last',
    };
    const incidents = [...d.INCIDENTS].sort((a: any, b: any) => Number(a.status === 'Resolved') - Number(b.status === 'Resolved'));
    return { kpis, lines, table, incidents };
  });
}
