import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import { DataService } from './data.service';
import { tzLabel, tzOffsetMin } from './util';

export interface Interval {
  time: string;
  forecast: number | null;
  required: number | null;
  scheduled: number | null;
  actual: number | null;
  loggedIn: number | null;
}

// Interval numbers for the Intervals page. Order of sources: MongoDB (when the backend is running), then intervals.csv, then built-in sample data.
@Injectable({ providedIn: 'root' })
export class WfmService {
  private data = inject(DataService);
  private api = inject(ApiService);

  readonly intervals = signal<Interval[]>([]);
  readonly source = signal('Sample data');
  /** The time zone the interval times are shown in. The data itself is in Johannesburg time. */
  readonly viewTz = signal('Africa/Johannesburg');
  readonly message = signal<{ text: string; kind: string }>({ text: '', kind: '' });

  readonly tzOptions = computed(() => {
    const zones = new Map<string, string>([[this.data.d.TIMEZONE, 'Johannesburg']]);
    Object.values<any>(this.data.d.LOCATIONS).forEach((l) => {
      if (!zones.has(l.tz)) zones.set(l.tz, l.city);
    });
    return [...zones].map(([tz, city]) => ({ tz, label: `${city} (${tzLabel(tz)})` }));
  });

  /** Moves an HH:MM time from Johannesburg time into the chosen zone. */
  shiftTime(hhmm: string): string {
    const [h, m] = hhmm.split(':').map(Number);
    const delta = tzOffsetMin(this.viewTz()) - tzOffsetMin(this.data.d.TIMEZONE);
    const t = (((h * 60 + m + delta) % 1440) + 1440) % 1440;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  }

  setMsg(text: string, kind = '') {
    this.message.set({ text, kind });
  }

  /** Only intervals up to the current Johannesburg time keep their actual and logged-in numbers. */
  private untilNow(rows: Interval[]): Interval[] {
    const now = this.data.d.NOW_INTERVAL;
    // Required staff follow the busy-level target in Settings, so changing it changes the chart.
    return rows.map((r, i) => {
      const row = r.forecast === null ? r : { ...r, required: this.data.d.requiredFor(r.forecast) };
      return i <= now ? row : { ...row, actual: null, loggedIn: null };
    });
  }

  async loadDefault(): Promise<string> {
    if (this.data.apiOnline) {
      try {
        const res = await this.api.get('/api/intervals');
        const rows: Interval[] = res.ok ? await res.json() : [];
        if (rows.length) {
          this.intervals.set(this.untilNow(rows));
          this.source.set('MongoDB');
          return 'MongoDB';
        }
      } catch {
        /* fall through to the file */
      }
    }
    try {
      const res = await this.api.get('/api/default-intervals');
      if (!res.ok) throw new Error('not found');
      this.intervals.set(this.untilNow(this.parseCsv(await res.text())));
      this.source.set('intervals.csv');
      return 'intervals.csv';
    } catch {
      this.intervals.set(this.data.d.buildIntervals());
      this.source.set('Sample data');
      return '';
    }
  }

  async save(rows: Interval[]): Promise<boolean> {
    if (!this.data.apiOnline) return false;
    try {
      const res = await this.api.put('/api/intervals', { rows });
      return res.ok;
    } catch {
      return false;
    }
  }

  // CSV import. Expected header: time,forecast,actual,required,scheduled,loggedin
  parseCsv(text: string): Interval[] {
    // Excel saves CSV with a hidden byte-order mark that would break the first header name.
    const lines = text.replace(/^﻿/, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) throw new Error('The file needs a header row and at least one interval.');
    const header = lines[0].toLowerCase().split(',').map((h) => h.trim());
    const missing = ['time', 'forecast', 'required', 'scheduled'].filter((k) => !header.includes(k));
    if (missing.length) throw new Error('Missing columns: ' + missing.join(', ') + '.');
    const col = (k: string) => header.indexOf(k);
    const num = (v: string | undefined, line: number) => {
      if (v === undefined || v === '') return null;
      const n = Number(v);
      if (Number.isNaN(n)) throw new Error(`Line ${line}: "${v}" is not a number.`);
      return n;
    };
    return lines.slice(1).map((ln, k) => {
      const line = k + 2;
      const c = ln.split(',').map((s) => s.trim());
      const time = c[col('time')];
      if (!/^\d{2}:\d{2}$/.test(time || '')) throw new Error(`Line ${line}: time must look like 08:15.`);
      return {
        time,
        forecast: num(c[col('forecast')], line),
        required: num(c[col('required')], line),
        scheduled: num(c[col('scheduled')], line),
        actual: col('actual') >= 0 ? num(c[col('actual')], line) : null,
        loggedIn: col('loggedin') >= 0 ? num(c[col('loggedin')], line) : null,
      };
    });
  }

  async importFile(file: File) {
    this.setMsg(`Reading ${file.name}…`);
    try {
      const rows = this.parseCsv(await file.text());
      this.intervals.set(rows);
      this.source.set('Imported: ' + file.name);
      const saved = await this.save(rows);
      const tail = saved
        ? ' and saved them to MongoDB'
        : this.data.apiOnline ? '. Could not save them to MongoDB' : '. Not saved, because the backend is not running';
      this.setMsg(`Loaded ${rows.length} intervals from ${file.name}${tail}.`, saved || !this.data.apiOnline ? 'ok' : 'error');
    } catch (err: any) {
      this.setMsg(err.message, 'error');
    }
  }

  downloadTemplate() {
    const rows = ['time,forecast,actual,required,scheduled,loggedin', '08:00,30,28,4,2,2', '08:15,34,,4,2,2'];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'interval-template.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /** Put the numbers from intervals.csv back, in MongoDB too when it is running. */
  async reset() {
    let fromFile = false;
    try {
      const res = await this.api.get('/api/default-intervals');
      if (res.ok) {
        const rows = this.parseCsv(await res.text());
        fromFile = true;
        await this.save(rows);
      }
    } catch {
      /* handled below */
    }
    const source = await this.loadDefault();
    this.setMsg(
      fromFile ? `Default data restored from intervals.csv (now showing ${source}).` : 'Could not read intervals.csv, so the built-in sample data is shown.',
      fromFile ? 'ok' : 'error',
    );
  }
}
