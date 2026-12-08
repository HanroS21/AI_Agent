import { Component, computed, inject } from '@angular/core';
import { Calc } from '../core/calc';
import { DataService } from '../core/data.service';
import { TableData, kpi, pill, strong, trendOf } from '../core/models';
import { avg, daysTo, fmtDate, fmtHour } from '../core/util';
import { DataTable } from '../shared/data-table';
import { Kpi } from '../shared/kpi';

@Component({
  selector: 'app-people',
  imports: [Kpi, DataTable],
  template: `
  <section id="view-people" data-company="exahtech" aria-label="People">
    <div class="kpis wide eight">@for (k of vm().kpis; track k.label) { <div appKpi [item]="k"></div> }</div>
    <div class="panel block">
      <h2>Schedule adherence and workload</h2>
      <p class="sub">Human agents. Adherence below 90% or shrinkage above 20% is flagged.</p>
      <div appTable [data]="vm().agents"></div>
    </div>
    <div class="panel block">
      <h2>Training and certification due</h2>
      <p class="sub">Soonest first. Overdue items are marked.</p>
      <div appTable [data]="vm().training"></div>
    </div>
  </section>`,
})
export class People {
  private data = inject(DataService);
  private calc = inject(Calc);

  readonly vm = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    const d = this.data.d;
    const P = d.PEOPLE;
    const humans: any[] = d.AGENTS.filter((a: any) => a.type === 'human');
    const s = this.calc.s;
    const adh = avg(humans.map((a) => a.adherence));
    const kpis = [
      kpi('Human agents', humans.length, '', `${d.AGENTS.length - humans.length} AI agents alongside`),
      kpi('Support staff', P.supportStaff, '', 'Supervisors, QA, trainers, tech'),
      kpi('Attrition', P.attrition, '%', `Annualised. Target ${P.attritionTarget}%`, P.attrition > P.attritionTarget, trendOf(P.attrition, P.attritionPrev, 'down')),
      kpi('Absenteeism', P.absenteeism, '%', `Target ${P.absenteeismTarget}%`, P.absenteeism > P.absenteeismTarget, trendOf(P.absenteeism, P.absenteeismPrev, 'down')),
      kpi('Schedule adherence', adh.toFixed(0), '%', 'Human agents', adh < s.adherenceMin),
      kpi('Overtime this month', P.overtimeHours, 'h', 'Month to date'),
      kpi('Open vacancies', P.vacancies, '', `${P.inTraining} new hires in training`, P.vacancies > 2),
      kpi('Training complete', P.trainingDone, '%', 'Required courses', P.trainingDone < 90, trendOf(P.trainingDone, P.trainingDonePrev, 'up')),
    ];
    const agents: TableData = {
      heads: ['Agent', 'Skill', 'Shift', 'Hours per week', 'Adherence', 'Occupancy', 'Shrinkage'],
      rows: humans.map((a) => [strong(a.name), a.skill, `${fmtHour(a.shift[0])} to ${fmtHour(a.shift[1])}`, `${a.contracted} h`,
        a.adherence < s.adherenceMin ? pill('warn', `${a.adherence}%`) : `${a.adherence}%`, `${a.occupancy}%`,
        a.shrinkage > s.shrinkageMax ? pill('warn', `${a.shrinkage}%`) : `${a.shrinkage}%`]),
    };
    const training: TableData = {
      heads: ['Agent', 'Course', 'Due', 'Status'],
      rows: [...d.TRAINING_DUE].sort((a: any, b: any) => daysTo(a.due) - daysTo(b.due)).map((t: any) => {
        const dd = daysTo(t.due);
        return [strong(t.who), t.item, fmtDate(t.due), dd < 0 ? pill('bad', `${-dd} days overdue`) : dd <= 7 ? pill('warn', `Due in ${dd} days`) : pill('ok', `Due in ${dd} days`)];
      }),
    };
    return { kpis, agents, training };
  });
}
