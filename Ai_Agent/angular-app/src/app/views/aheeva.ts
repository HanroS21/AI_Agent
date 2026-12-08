import { Component, computed, inject } from '@angular/core';
import { Calc } from '../core/calc';
import { DataService } from '../core/data.service';
import { RankItem, kpi, trendOf } from '../core/models';
import { num } from '../core/util';
import { CoLogo } from '../shared/co-logo';
import { DataTable } from '../shared/data-table';
import { Kpi } from '../shared/kpi';
import { RankList } from '../shared/rank-list';
import { DeepDives } from './deep-dives';

@Component({
  selector: 'app-aheeva',
  imports: [Kpi, DataTable, RankList, CoLogo, DeepDives],
  template: `
  <section id="view-aheeva" data-company="aheeva" aria-label="Aheeva overview">
    <div class="co-banner" data-company="aheeva"><app-co-logo company="aheeva" size="lg" /><p>{{ vm().about }}</p></div>
    <div class="kpis wide six">@for (k of vm().kpis; track k.label) { <div appKpi [item]="k"></div> }</div>

    <div class="panel block">
      <h2>Aheeva 10 upgrade</h2>
      <p class="sub">{{ vm().upgradeSub }}</p>
      <ul appRank [items]="vm().upgrade"></ul>
    </div>

    <div class="panel block" data-line="engage">
      <h2>Engage: clients</h2>
      <p class="sub">Aheeva 10 omnichannel engagement, AI voice and digital agents, agent assist and case management.</p>
      @if (vm().engage; as t) { <div appTable [data]="t"></div> } @else { <p class="none">No clients use this service line yet.</p> }
    </div>

    <app-deep-dives which="aheeva" />

    <div class="panel block">
      <h2><app-co-logo company="aheeva" size="xs" /> products</h2>
      <p class="sub">Health of every product that belongs to Aheeva.</p>
      <div appTable [data]="vm().health"></div>
    </div>
  </section>`,
})
export class Aheeva {
  private data = inject(DataService);
  private calc = inject(Calc);

  readonly vm = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    const d = this.data.d;
    const C: any[] = d.CLIENTS;
    const t = this.calc.totals();
    const prev = this.calc.totalsPrev();
    const live = C.filter((c) => d.UPGRADES[c.id].state === 'live').length;
    const h = this.calc.productHealth('aheeva');
    const meeting = C.filter((c) => c.sl >= c.slTarget).length;
    const ai: any[] = d.AGENTS.filter((a: any) => a.type === 'ai');
    const kpis = [
      kpi('Live on Aheeva 10', live, `of ${C.length}`, 'Clients on the current platform', live < C.length),
      kpi('Contacts this month', num(t.contacts), '', `${num(t.human)} handled by people`, false, trendOf(t.contacts, prev.contacts, 'up', '%', 1, true)),
      kpi('Resolved by AI', t.containment.toFixed(0), '%', 'No person needed', false, trendOf(t.containment, prev.containment, 'up')),
      kpi('Clients meeting target', meeting, `of ${C.length}`, 'Service level against contract', meeting < C.length, trendOf(meeting, prev.meeting, 'up', '', 0)),
      kpi('AI agents', ai.length, '', `${ai.filter((a) => a.status !== 'offline').length} working now`),
      kpi('Products healthy', h.healthy, `of ${h.items.length}`, 'Aheeva products', h.healthy < h.items.length),
    ];
    const upgrade: RankItem[] = C.map((c) => {
      const s = this.calc.upgradeStatus(c.id);
      return { name: c.name, sub: s.note, w: s.progress, color: s.color, val: `${s.progress}%`, valSub: s.text };
    });
    return {
      about: d.COMPANIES.aheeva.about, kpis, upgrade,
      upgradeSub: `${live} of ${C.length} clients are live on Aheeva 10. An upgrade that is under 80% done with 30 days or less to go is marked at risk.`,
      engage: this.calc.lineTable('engage'),
      health: this.calc.healthTable('aheeva'),
    };
  });
}
