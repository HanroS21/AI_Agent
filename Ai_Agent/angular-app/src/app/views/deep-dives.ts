import { Component, computed, inject, input } from '@angular/core';
import { Calc, STATUS_TEXT } from '../core/calc';
import { DataService } from '../core/data.service';
import { TableData, pill, strong } from '../core/models';
import { num } from '../core/util';
import { DataTable } from '../shared/data-table';
import { Icon } from '../shared/icon';

// The product panels: Dial IQ and Recording on the Aheeva page, CLI Manager, AuthentiCall and TeamsCaller on the BullTech page.
@Component({
  selector: 'app-deep-dives',
  imports: [DataTable, Icon],
  host: { class: 'stack', style: 'display: block' },
  template: `
    @for (p of panels(); track p.title) {
      <div class="panel line-panel" [attr.data-line]="p.line">
        <h2><span class="ico"><app-icon [name]="p.line" /></span>{{ p.title }}</h2>
        <p class="sub">{{ p.about }}</p>
        <div appTable [data]="p.table"></div>
      </div>
    }`,
})
export class DeepDives {
  readonly which = input.required<'aheeva' | 'bulltech'>();
  private data = inject(DataService);
  private calc = inject(Calc);

  readonly panels = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    const d = this.data.d;
    const s = this.calc.s;
    const status = (cls: string) => pill(cls, STATUS_TEXT[cls]);

    const dial: TableData = {
      heads: ['Campaign', 'Client', 'Dialled today', 'Answer rate', 'Right-party contact', 'Dialer abandon', 'Status'],
      rows: d.DIALIQ.map((x: any) => [strong(x.name), this.calc.clientLinkById(x.client), num(x.dialledNow ?? x.dialled), `${x.answer}%`, `${x.contact}%`, `${x.abandon}%`,
        status(x.abandon > s.dialAbandonMax ? 'bad' : x.abandon > s.dialAbandonMax - 1 ? 'warn' : 'ok')]),
    };

    const cli: TableData = {
      heads: ['Client', 'Numbers in pool', 'Flagged as spam-likely', 'Reputation score', 'Rotated today', 'Status'],
      rows: d.CLI_POOLS.map((p: any) => {
        const share = (p.flagged / p.numbers) * 100;
        return [this.calc.clientLinkById(p.client), num(p.numbers), { text: String(p.flagged), muted: `(${share.toFixed(1)}%)` },
          `${p.score} of 100`, String(p.rotated), status(share > s.cliFlaggedMax ? 'bad' : share > s.cliFlaggedMax / 2 || p.score < 80 ? 'warn' : 'ok')];
      }),
    };

    const auth: TableData = {
      heads: ['Client', 'Calls verified', 'Success rate', 'Time to verify', 'Spoofs stopped', 'Status'],
      rows: Object.entries<any>(d.AUTHENTICALL).map(([id, a]) => {
        const u = d.SERVICE_USAGE[id].optimize;
        return [this.calc.clientLinkById(id), num(u.verified), `${a.success}%`, `${a.ms} ms`, num(u.blocked),
          status(a.success < s.authSuccessMin - 2 ? 'bad' : a.success < s.authSuccessMin || a.ms > 300 ? 'warn' : 'ok')];
      }),
    };

    const teams: TableData = {
      heads: ['Client', 'Seats', 'Active today', 'Call quality', 'Failed calls', 'Status'],
      rows: Object.entries<any>(d.TEAMSCALLER).map(([id, t]) => {
        const u = d.SERVICE_USAGE[id].communicate;
        return [this.calc.clientLinkById(id), num(u.seats), num(t.activeNow ?? t.activeToday), `${u.mos.toFixed(1)} of 5`, `${t.failed}%`,
          status(t.failed > s.teamsFailedMax + 1 || u.mos < s.mosRisk ? 'bad' : t.failed > s.teamsFailedMax || u.mos < s.mosHealthy ? 'warn' : 'ok')];
      }),
    };

    const rec: TableData = {
      heads: ['Client', 'Calls recorded', 'Aim', 'Status'],
      rows: d.CLIENTS.map((c: any) => ({ c, s: this.calc.lineStatus(c, 'optimize') })).filter((r: any) => r.s.used)
        .map((r: any) => [this.calc.clientLink(r.c), `${r.s.u.recorded}%`, '98% or more', status(r.s.cls)]),
    };

    return this.which() === 'aheeva'
      ? [
          { line: 'optimize', title: 'Dial IQ', about: 'Outbound campaigns. Calls the dialer abandons should stay under 3%.', table: dial },
          { line: 'optimize', title: 'Recording and quality monitoring', about: 'Recorded calls can be scored by a quality analyst. Aim to record 98% or more.', table: rec },
        ]
      : [
          { line: 'optimize', title: 'CLI Manager', about: 'The phone numbers customers see. A flagged number is one labelled spam-likely on handsets.', table: cli },
          { line: 'optimize', title: 'AuthentiCall', about: 'Number verification, so customers know a call really is from the client.', table: auth },
          { line: 'communicate', title: 'TeamsCaller', about: 'Calling inside Microsoft Teams.', table: teams },
        ];
  });
}
