import { Component, computed, inject } from '@angular/core';
import { ClockService } from '../core/clock.service';
import { Calc } from '../core/calc';
import { DataService } from '../core/data.service';
import { RankItem, TableData, pill } from '../core/models';
import { daysTo, dayText, fmtDate, fmtH, nb, num, timeIn, tzLabel } from '../core/util';
import { DataTable } from '../shared/data-table';
import { RankList } from '../shared/rank-list';

@Component({
  selector: 'app-clients',
  imports: [DataTable, RankList],
  template: `
  <section id="view-clients" data-company="exahtech" aria-label="Clients">
    <div class="panel">
      <h2>All clients</h2>
      <p class="sub">Overall health is the worst result across the service lines a client uses.</p>
      <div id="clTable" appTable [data]="vm().all"></div>
    </div>

    <div class="panel block">
      <h2>Regions and time zones</h2>
      <p class="sub">Where each client is, whether they are open right now, and how much of their day the staffed shifts cover ({{ vm().teams }}).</p>
      <div id="clRegions" appTable [data]="vm().regions"></div>
    </div>

    <div class="panel block">
      <h2>Deployment and support</h2>
      <p class="sub">Where each client's modules run, how they are supported, and when the support contract ends.</p>
      <div id="clDeploy" appTable [data]="vm().deploy"></div>
    </div>

    <div class="grid bottom-2">
      <div class="panel">
        <h2>Service level against contract</h2>
        <p class="sub">Each bar is the service level this month. The target is shown beside it.</p>
        <ul id="clSla" appRank [items]="vm().sla"></ul>
      </div>
      <div class="panel">
        <h2>Contract renewals</h2>
        <p class="sub">Soonest first. Renewals under 60 days away need a conversation.</p>
        <div id="clRenewals" appTable [data]="vm().renewals"></div>
      </div>
    </div>
  </section>`,
})
export class Clients {
  private data = inject(DataService);
  private calc = inject(Calc);
  private clock = inject(ClockService);

  readonly vm = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    this.clock.tick();
    const d = this.data.d;
    const C: any[] = d.CLIENTS;

    const all: TableData = {
      heads: ['Client', 'Sector', 'Services used', 'Contacts', 'Service level', 'CSAT', 'Renewal', 'Overall'],
      rows: C.map((c) => {
        const o = this.calc.clientOverall(c);
        const used = d.SERVICE_LINES.filter((l: any) => this.calc.lineStatus(c, l.id).used);
        return [this.calc.clientLink(c), c.sector, { tags: used.map((l: any) => ({ text: l.name, line: l.id })), slim: true },
          num(c.contacts), { text: `${c.sl}%`, muted: `target ${c.slTarget}%` }, c.csat.toFixed(1), fmtDate(c.renewal), pill(o.cls, o.text)];
      }),
    };

    const regions: TableData = {
      heads: ['Client', 'Country', 'Local time', 'Open hours (local)', 'Right now', 'Same hours in SAST', 'Shift cover'],
      rows: C.map((c) => {
        const l = d.LOCATIONS[c.id];
        const cv = this.calc.coverage(l);
        return [this.calc.clientLink(c),
          { text: l.country, sub: l.region },
          { text: timeIn(l.tz), muted: tzLabel(l.tz) },
          { text: nb(`${fmtH(l.hours[0])} to ${fmtH(l.hours[1])}`), sub: dayText(l.days) },
          this.calc.isOpenNow(l) ? pill('ok', 'Open') : pill('plain', 'Closed'),
          nb(`${fmtH(cv.s)} to ${fmtH(cv.e)}`),
          cv.cls === 'ok' ? pill('ok', 'Fully covered') : cv.cls === 'warn' ? pill('warn', `${+cv.gap.toFixed(1)} h not covered`) : pill('bad', 'Not covered')];
      }),
    };

    const deploy: TableData = {
      heads: ['Client', 'Hosting', 'Support', 'Support ends', 'Connects with', 'Modules deployed'],
      rows: C.map((c) => {
        const dep = d.DEPLOYMENTS[c.id];
        const days = this.calc.supportDays(c);
        const ends = days < 0 ? pill('bad', `Ended ${fmtDate(dep.supportEnds)}`) : days <= 60 ? pill('warn', `${fmtDate(dep.supportEnds)} · ${days} days`) : fmtDate(dep.supportEnds);
        return [this.calc.clientLink(c), dep.hosting, dep.support, ends, dep.links.join(', '), { tags: dep.modules.map((m: string) => ({ text: m })) }];
      }),
    };

    const sla: RankItem[] = C.map((c) => {
      const s = this.calc.clientStatus(c);
      return { name: c.name, sub: c.sector, w: c.sl, color: s.color, val: `${c.sl}%`, valSub: `target ${c.slTarget}% · ${c.breaches} breach${c.breaches === 1 ? '' : 'es'}` };
    });

    const renewals: TableData = {
      heads: ['Client', 'Ends', 'Days left', 'Overall'],
      rows: [...C].sort((a, b) => daysTo(a.renewal) - daysTo(b.renewal)).map((c) => {
        const dd = daysTo(c.renewal);
        const o = this.calc.clientOverall(c);
        return [this.calc.clientLink(c), fmtDate(c.renewal), dd <= this.calc.s.renewalDays ? pill('warn', `${dd} days`) : `${dd} days`, pill(o.cls, o.text)];
      }),
    };

    return { all, regions, deploy, sla, renewals, teams: this.calc.teamsText() };
  });
}
