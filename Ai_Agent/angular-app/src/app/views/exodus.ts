import { Component, computed, inject } from '@angular/core';
import { Calc, COL } from '../core/calc';
import { DataService } from '../core/data.service';
import { RankItem, TableData, kpi, pill, strong, trendOf } from '../core/models';
import { daysTo, fmtDate, num } from '../core/util';
import { CoLogo } from '../shared/co-logo';
import { DataTable } from '../shared/data-table';
import { Kpi } from '../shared/kpi';
import { RankList } from '../shared/rank-list';

@Component({
  selector: 'app-exodus',
  imports: [Kpi, DataTable, RankList, CoLogo],
  template: `
  <section id="view-exodus" data-company="exahtech" aria-label="Exodus AI">
    <div class="co-banner" data-company="exahtech"><app-co-logo company="exodus" size="lg" /><p>AI that predicts behaviour and recommends the next best action.</p></div>
    <div class="panel">
      <h2>Predictions and next best actions</h2>
      <p class="sub">Models that predict behaviour and recommend what to do next. Watch accuracy, and retrain a model when it drifts.</p>
      <div class="kpis wide five">@for (k of vm().kpis; track k.label) { <div appKpi [item]="k"></div> }</div>
      <div appTable [data]="vm().models"></div>
    </div>

    <div class="panel block">
      <h2>Next best action acceptance by client</h2>
      <p class="sub">How often agents take the action the AI recommends.</p>
      <ul appRank [items]="vm().clients"></ul>
    </div>
  </section>`,
})
export class Exodus {
  private data = inject(DataService);
  private calc = inject(Calc);

  readonly vm = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    const d = this.data.d;
    const due = d.EXODUS_MODELS.filter(this.calc.modelDue).length;
    const suggested = d.EXODUS_TODAY.suggestionsNow ?? d.EXODUS_TODAY.suggestions;
    const accepted = d.EXODUS_TODAY.acceptedNow ?? d.EXODUS_TODAY.accepted;
    const rate = (accepted / suggested) * 100;
    const kpis = [
      kpi('Suggestions today', num(suggested), '', 'Next best actions offered'),
      kpi('Accepted', rate.toFixed(0), '%', `${num(accepted)} taken up`, false, trendOf(rate, d.EXODUS_TODAY.acceptedPrevPct, 'up')),
      kpi('Handle time change', d.EXODUS_TODAY.handleTimeChange.toFixed(1), 'min', 'When the advice is followed'),
      kpi('Models in production', d.EXODUS_MODELS.length, '', 'Predicting and recommending'),
      kpi('Need retraining', due, '', 'Drifting or out of date', due > 0),
    ];
    const models: TableData = {
      heads: ['Model', 'What it does', 'Clients', 'Score', 'This month', 'Last retrained', 'Status'],
      rows: d.EXODUS_MODELS.map((m: any) => [strong(m.name), m.about, String(m.clients),
        { text: `${m.score}%`, muted: m.measure }, `${m.change > 0 ? '+' : ''}${m.change} pts`,
        { text: fmtDate(m.retrained), muted: `${-daysTo(m.retrained)} days ago` },
        this.calc.modelDue(m) ? pill('warn', 'Retrain due') : pill('ok', 'Healthy')]),
    };
    const clients: RankItem[] = [...d.CLIENTS].sort((a: any, b: any) => d.EXODUS_ACCEPT[b.id] - d.EXODUS_ACCEPT[a.id]).map((c: any) => {
      const v = d.EXODUS_ACCEPT[c.id];
      return { name: c.name, sub: c.sector, w: v, color: v >= 70 ? COL.lime : v >= 60 ? COL.amber : COL.red, val: `${v}%`, valSub: 'suggestions accepted' };
    });
    return { kpis, models, clients };
  });
}
