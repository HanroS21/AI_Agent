import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ApiService } from '../core/api.service';
import { TableData, pill } from '../core/models';
import { DataTable } from '../shared/data-table';
import { browserName } from './account';

interface AuditRow { at: string; action: string; username: string; role: string; ok: boolean; ip: string; userAgent: string; detail: string }

const GROUPS: [string, string][] = [
  ['', 'Everything'], ['login', 'Sign-ins'], ['password', 'Password changes'], ['2fa', 'Two-step sign-in'], ['settings', 'Settings'],
  ['data', 'Data changes'], ['intervals', 'Interval imports'], ['alert', 'Alerts'], ['user', 'Accounts'], ['backup', 'Backups'],
];

// Who did what, when and from where. Only for administrators.
@Component({
  selector: 'app-audit',
  imports: [DataTable],
  template: `
  <section id="view-audit" data-company="exahtech" aria-label="Audit log">
    <div class="panel">
      <h2>Audit log</h2>
      <p class="sub">Every sign-in, failed try and change to settings or data. Passwords and codes are never recorded. Entries are kept for 180 days.</p>
      <div class="audit-filters">
        <label for="auditGroup">Show</label>
        <select id="auditGroup" class="select" (change)="group.set($any($event.target).value); load()">
          @for (g of groups; track g[0]) { <option [value]="g[0]">{{ g[1] }}</option> }
        </select>
        <label for="auditUser">Person</label>
        <input id="auditUser" class="search" type="search" placeholder="username" [value]="user()" (input)="user.set($any($event.target).value)" (keydown.enter)="load()">
        <label class="check"><input type="checkbox" [checked]="problemsOnly()" (change)="problemsOnly.set($any($event.target).checked); load()"> Only failures</label>
        <button type="button" class="btn small" (click)="load()">{{ busy() ? 'Loading…' : 'Refresh' }}</button>
      </div>
      @if (error()) { <p class="msg error" role="alert">{{ error() }}</p> }
      @if (rows().length) { <div appTable [data]="table()"></div> } @else if (!busy()) { <p class="esc-empty">Nothing matches.</p> }
      <p class="notes">Showing the newest {{ rows().length }} entries.</p>
    </div>
  </section>`,
})
export class Audit implements OnInit {
  private api = inject(ApiService);
  readonly groups = GROUPS;
  readonly group = signal('');
  readonly user = signal('');
  readonly problemsOnly = signal(false);
  readonly rows = signal<AuditRow[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');

  readonly table = computed<TableData>(() => ({
    heads: ['When', 'Who', 'What', 'Result', 'Browser', 'Address'],
    rows: this.rows().map((r) => [
      new Date(r.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      { text: r.username || '—', sub: r.role || undefined },
      { text: r.action, sub: r.detail || undefined },
      r.ok ? pill('ok', 'OK') : pill('bad', 'Failed'),
      browserName(r.userAgent),
      r.ip,
    ]),
    extra: 'wrap-last',
  }));

  ngOnInit() { this.load(); }

  async load() {
    this.busy.set(true);
    this.error.set('');
    const q = new URLSearchParams({ limit: '200' });
    if (this.group()) q.set('action', this.group());
    if (this.user().trim()) q.set('user', this.user().trim());
    if (this.problemsOnly()) q.set('ok', 'false');
    try {
      const res = await this.api.get('/api/audit?' + q);
      if (res.ok) this.rows.set(await res.json());
      else this.error.set((await res.json().catch(() => ({}))).error ?? 'Could not load the log.');
    } catch {
      this.error.set('Cannot reach the server.');
    }
    this.busy.set(false);
  }
}
