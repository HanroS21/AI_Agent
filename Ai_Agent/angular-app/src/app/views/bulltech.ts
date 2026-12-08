import { Component, computed, inject } from '@angular/core';
import { Calc } from '../core/calc';
import { DataService } from '../core/data.service';
import { kpi } from '../core/models';
import { num } from '../core/util';
import { CoLogo } from '../shared/co-logo';
import { DataTable } from '../shared/data-table';
import { Kpi } from '../shared/kpi';
import { DeepDives } from './deep-dives';

@Component({
  selector: 'app-bulltech',
  imports: [Kpi, DataTable, CoLogo],
  template: `
  <section id="view-bulltech" data-company="bulltech" aria-label="BullTech overview">
    <div class="co-banner" data-company="bulltech"><app-co-logo company="bulltech" size="lg" /><p>{{ vm().about }}</p></div>
    <div class="kpis wide six">@for (k of vm().kpis; track k.label) { <div appKpi [item]="k"></div> }</div>

    <div class="panel block" data-line="communicate">
      <h2>Communicate: clients</h2>
      <p class="sub">BTVoice cloud UC, TeamsCaller for Microsoft Teams and the BT SBC voice infrastructure.</p>
      @if (vm().communicate; as t) { <div appTable [data]="t"></div> } @else { <p class="none">No clients use this service line yet.</p> }
    </div>

    <div class="panel block" data-line="connect">
      <h2>Connect: clients</h2>
      <p class="sub">Numbers, porting, SIP trunking and calling plans on the carrier network.</p>
      @if (vm().connect; as t) { <div appTable [data]="t"></div> } @else { <p class="none">No clients use this service line yet.</p> }
    </div>

    <div class="panel block">
      <h2><app-co-logo company="bulltech" size="xs" /> products</h2>
      <p class="sub">Health of every product that belongs to BullTech.</p>
      <div appTable [data]="vm().health"></div>
    </div>
  </section>`,
})
export class BullTech {
  private data = inject(DataService);
  private calc = inject(Calc);

  readonly vm = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    const h = this.calc.productHealth('bulltech');
    const peak = this.calc.sumUsage('connect', (u) => u.peak);
    const cap = this.calc.sumUsage('connect', (u) => u.channels);
    const kpis = [
      kpi('Active seats', num(this.calc.sumUsage('communicate', (u) => u.seats)), '', 'BTVoice and TeamsCaller'),
      kpi('Voice minutes', `${Math.round(this.calc.sumUsage('communicate', (u) => u.minutes) / 1000)}k`, '', 'This month'),
      kpi('Channels at peak', cap ? ((peak / cap) * 100).toFixed(0) : 0, '%', `${peak} of ${cap} in use at once`, !!cap && peak / cap > 0.8),
      kpi('Numbers managed', num(this.calc.sumUsage('connect', (u) => u.numbers)), '', `${this.calc.sumUsage('connect', (u) => u.ports)} porting requests open`),
      kpi('Spoofs stopped', num(this.calc.sumUsage('optimize', (u) => u.blocked)), '', 'By AuthentiCall'),
      kpi('Products healthy', h.healthy, `of ${h.items.length}`, 'BullTech products', h.healthy < h.items.length),
    ];
    return {
      about: this.data.d.COMPANIES.bulltech.about, kpis,
      communicate: this.calc.lineTable('communicate'),
      connect: this.calc.lineTable('connect'),
      health: this.calc.healthTable('bulltech'),
    };
  });
}

@Component({
  selector: 'app-btproducts',
  imports: [DeepDives],
  template: `<section id="view-btproducts" data-company="bulltech" aria-label="BullTech product deep dives"><app-deep-dives which="bulltech" /></section>`,
})
export class BtProducts {}
