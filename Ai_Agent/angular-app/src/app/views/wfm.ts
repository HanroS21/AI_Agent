import { Component, computed, inject } from '@angular/core';
import { AuthService } from '../core/auth.service';
import { DataService } from '../core/data.service';
import { TableData } from '../core/models';
import { WfmService } from '../core/wfm.service';
import { avg } from '../core/util';
import { DataTable } from '../shared/data-table';
import { ChartLine, TimeChart } from '../shared/time-chart';

@Component({
  selector: 'app-wfm',
  imports: [DataTable, TimeChart],
  template: `
  <section id="view-wfm" data-company="aheeva" aria-label="Interval and staffing view">
    <div class="wfm-bar">
      <p class="sub" id="wfmSource">{{ sourceText() }}</p>
      <div class="wfm-actions">
        <label class="field-label" for="tzSelect">Show times in</label>
        <select class="select" id="tzSelect" aria-label="Time zone for interval times" (change)="wfm.viewTz.set($any($event.target).value)">
          @for (o of wfm.tzOptions(); track o.tz) { <option [value]="o.tz" [selected]="o.tz === wfm.viewTz()">{{ o.label }}</option> }
        </select>
        @if (auth.isAdmin()) {
          <button type="button" class="btn" id="csvButton" (click)="file.click()">Import CSV</button>
          <input #file type="file" id="csvFile" accept=".csv,text/csv" hidden aria-label="Choose a CSV file of intervals" (change)="onFile($event)">
        }
        <button type="button" class="btn ghost" id="csvTemplate" (click)="wfm.downloadTemplate()">Download template</button>
        @if (auth.isAdmin()) { <button type="button" class="btn ghost" id="resetData" (click)="wfm.reset()">Reset to default data</button> }
      </div>
    </div>
    @if (wfm.message().text) { <p class="msg" [class]="'msg ' + wfm.message().kind" id="importMsg" role="status">{{ wfm.message().text }}</p> }

    <div class="kpis">
      @for (k of kpis(); track k.label) { <div class="kpi" [class.alert]="k.alert"><span>{{ k.label }}</span><b>{{ k.v }}<small>{{ k.unit }}</small></b></div> }
    </div>

    <div class="panel block">
      <h2>Forecast against actual</h2>
      <p class="sub">Contacts per 15-minute interval. The gap between the lines is the forecast error.</p>
      <app-time-chart [lines]="forecastLines()" ariaLabel="Forecast against actual contacts per interval" />
    </div>
    <div class="panel block">
      <h2>Staffing: required, scheduled and logged in</h2>
      <p class="sub">Human agents per interval. Logged in below required means the service target is at risk.</p>
      <app-time-chart [lines]="staffLines()" ariaLabel="Required, scheduled and logged-in staff per interval" />
    </div>
    <div class="panel block">
      <h2>Short-staffed intervals</h2>
      <p class="sub">Past intervals where logged-in agents fell below the number required.</p>
      @if (gaps(); as g) { <div appTable [data]="g"></div> } @else { <p class="esc-empty">No short-staffed intervals so far.</p> }
    </div>
  </section>`,
})
export class Wfm {
  readonly wfm = inject(WfmService);
  readonly auth = inject(AuthService);
  private data = inject(DataService);

  readonly sourceText = computed(() =>
    `15-minute intervals${this.wfm.viewTz() === this.data.d.TIMEZONE ? ' in South African time (SAST)' : `, shown in ${this.tz()} (staff still work Johannesburg shifts)`}. Source: ${this.wfm.source()}.`);
  private tz() {
    return this.wfm.tzOptions().find((o) => o.tz === this.wfm.viewTz())?.label ?? this.wfm.viewTz();
  }

  readonly kpis = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    const past = this.wfm.intervals().filter((i) => i.actual !== null);
    const fc = past.reduce((s, i) => s + (i.forecast ?? 0), 0);
    // Accuracy counts how far each interval was from its forecast, added up, against the total forecast. 100% would mean every interval was exact.
    const miss = past.reduce((s, i) => s + Math.abs((i.actual ?? 0) - (i.forecast ?? 0)), 0);
    const accuracy = fc ? Math.max(0, Math.round((1 - miss / fc) * 100)) : 0;
    const humans: any[] = this.data.d.AGENTS.filter((a: any) => a.type === 'human');
    const adh = Math.round(avg(humans.map((a) => a.adherence)));
    const short = past.filter((i) => (i.loggedIn ?? 0) < (i.required ?? 0)).length;
    return [
      { label: 'Forecast accuracy', v: past.length ? accuracy : 'n/a', unit: past.length ? '%' : '', alert: false },
      { label: 'Occupancy', v: Math.round(avg(humans.map((a) => a.occupancy))), unit: '%', alert: false },
      { label: 'Schedule adherence', v: adh, unit: '%', alert: adh < 90 },
      { label: 'Shrinkage', v: Math.round(avg(humans.map((a) => a.shrinkage))), unit: '%', alert: false },
      { label: 'Short intervals', v: short, unit: `of ${past.length}`, alert: short > 0 },
    ];
  });

  readonly forecastLines = computed<ChartLine[]>(() => {
    this.data.version(); // redraw when the lists are reloaded
    const I = this.wfm.intervals();
    return [
      { label: 'Forecast', color: '#8A8F7A', dashed: true, values: I.map((i) => i.forecast) },
      { label: 'Actual', color: '#F15519', values: I.map((i) => i.actual) },
    ];
  });
  readonly staffLines = computed<ChartLine[]>(() => {
    this.data.version(); // redraw when the lists are reloaded
    const I = this.wfm.intervals();
    return [
      { label: 'Required', color: '#F15519', dashed: true, values: I.map((i) => i.required) },
      { label: 'Scheduled', color: '#8A8F7A', values: I.map((i) => i.scheduled) },
      { label: 'Logged in', color: '#6AA10A', values: I.map((i) => i.loggedIn) },
    ];
  });

  readonly gaps = computed<TableData | null>(() => {
    this.data.version(); // redraw when the lists are reloaded
    const rows = this.wfm.intervals()
      .filter((iv) => iv.loggedIn !== null && (iv.required ?? 0) - iv.loggedIn > 0)
      .map((iv) => [this.wfm.shiftTime(iv.time), String(iv.forecast), String(iv.required), String(iv.loggedIn), { text: String((iv.required ?? 0) - (iv.loggedIn ?? 0)), td: 'short' }]);
    return rows.length ? { heads: ['Interval', 'Forecast', 'Required', 'Logged in', 'Short by'], rows } : null;
  });

  onFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    if (f) this.wfm.importFile(f);
    input.value = '';
  }
}
