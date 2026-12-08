import { Component, computed, inject } from '@angular/core';
import { COL } from '../core/calc';
import { DataService } from '../core/data.service';
import { LABEL, COLOR, ORDER } from '../core/nav';
import { RankItem, TableData, kpi, pill, strong } from '../core/models';
import { fmtPct } from '../core/util';
import { DataTable } from '../shared/data-table';
import { Kpi } from '../shared/kpi';
import { RankList } from '../shared/rank-list';

@Component({
  selector: 'app-perf',
  imports: [Kpi, DataTable, RankList],
  template: `
  <section id="view-perf" data-company="aheeva" aria-label="Quality and AI agents">
    <div class="panel">
      <h2>AI agent monitoring</h2>
      <p class="sub">Is each AI agent resolving contacts safely and quickly? Watch handover rate, confidence and flagged answers.</p>
      <div appTable [data]="vm().ai"></div>
    </div>

    <div class="grid bottom-2">
      <div class="panel">
        <h2>Why AI agents hand over</h2>
        <p class="sub">Reasons for escalation this month. Fixing the top reason removes the most work for people.</p>
        <ul appRank [items]="vm().reasons"></ul>
      </div>
      <div class="panel">
        <h2>Customer satisfaction by client</h2>
        <p class="sub">Average CSAT out of 5, month to date.</p>
        <ul appRank [items]="vm().csat"></ul>
      </div>
    </div>

    <div class="panel block">
      <h2>Compliance and QA</h2>
      <p class="sub">Privacy (POPIA), card data and quality review coverage.</p>
      <div class="kpis wide six">@for (k of vm().comp; track k.label) { <div appKpi [item]="k"></div> }</div>
    </div>

    <div class="grid bottom-2">
      <div class="panel">
        <h2>Quality scores</h2>
        <p class="sub">Average QA score from reviewed contacts. AI and human agents in one ranking.</p>
        <ul appRank [items]="vm().qa"></ul>
      </div>
      <div class="panel">
        <h2>Agents at a glance</h2>
        <p class="sub">Current status across the team.</p>
        <ul appRank [items]="vm().glance"></ul>
      </div>
    </div>
    <p class="notes">Figures are sample data. AI containment is the share of contacts an AI agent resolved without a person. First-contact resolution is the share of contacts solved in one interaction.</p>
  </section>`,
})
export class Perf {
  private data = inject(DataService);

  readonly vm = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    const d = this.data.d;
    const A: any[] = d.AGENTS;
    const ai = A.filter((a) => a.type === 'ai');

    const aiTable: TableData = {
      heads: ['AI agent', 'Clients', 'Resolved alone', 'Handover rate', 'Confidence', 'Flagged today', 'Answer time', 'Uptime'],
      rows: ai.map((a) => {
        const s = d.AI_STATS[a.id];
        return [strong(a.name), a.clients.map(d.clientName).join(', '), `${a.containment}%`,
          s.esc > 30 ? pill('warn', `${s.esc}%`) : `${s.esc}%`, s.conf < 80 ? pill('warn', `${s.conf}%`) : `${s.conf}%`,
          (s.flaggedNow ?? s.flagged) >= 4 ? pill('warn', String(s.flaggedNow ?? s.flagged)) : String(s.flaggedNow ?? s.flagged), `${s.latency.toFixed(1)} s`,
          s.uptime < 99.7 ? pill('warn', `${s.uptime}%`) : `${s.uptime}%`];
      }),
    };

    const maxR = Math.max(...d.ESC_REASONS.map((r: any) => r.n));
    const totalR = d.ESC_REASONS.reduce((s: number, r: any) => s + r.n, 0);
    const reasons: RankItem[] = d.ESC_REASONS.map((r: any) => ({ name: r.reason, w: (r.n / maxR) * 100, color: COL.orange, val: String(r.n), valSub: `${fmtPct((r.n / totalR) * 100)} of handovers` }));

    const csat: RankItem[] = [...d.CLIENTS].sort((a: any, b: any) => b.csat - a.csat).map((c: any) => ({
      name: c.name, sub: c.sector, w: (c.csat / 5) * 100, color: c.csat >= 4.3 ? COL.lime : c.csat >= 4.1 ? COL.amber : COL.red, val: c.csat.toFixed(1), valSub: 'out of 5',
    }));

    const P = d.COMPLIANCE;
    const flagged = Object.values<any>(d.AI_STATS).reduce((s, a) => s + (a.flaggedNow ?? a.flagged), 0);
    const comp = [
      kpi('Consent captured', P.consent, '%', 'Target 100%', P.consent < 99),
      kpi('Recordings within retention', P.retention, '%', 'POPIA retention policy'),
      kpi('Card data removed', P.cardRedaction, '%', 'From transcripts', P.cardRedaction < 99.5),
      kpi('Data requests open', P.dsarOpen, '', `${P.dsarOverdue} overdue`, P.dsarOverdue > 0),
      kpi('QA reviews done', P.qaDone, `of ${P.qaTarget}`, `${fmtPct((P.qaDone / P.qaTarget) * 100)} of target`, P.qaDone < P.qaTarget * 0.8),
      kpi('AI answers to review', flagged, '', 'Flagged today', flagged > 10),
    ];

    const qa: RankItem[] = [...A].sort((a, b) => b.qa - a.qa).map((a) => ({
      name: a.name, sub: `${a.type === 'ai' ? 'AI agent' : 'Human agent'} · ${a.skill}`, w: a.qa, color: a.color, val: String(a.qa), valSub: `FCR ${a.fcr}% · AHT ${a.aht} min`,
    }));

    const c: Record<string, number> = { handling: 0, available: 0, paused: 0, offline: 0 };
    A.forEach((a) => c[a.status]++);
    const glance: RankItem[] = ORDER.map((s) => ({ name: LABEL[s], dot: COLOR[s], w: (c[s] / A.length) * 100, color: COLOR[s], val: String(c[s]) }));

    return { ai: aiTable, reasons, csat, comp, qa, glance };
  });
}
