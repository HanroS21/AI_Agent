import { Component, computed, inject, signal } from '@angular/core';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { Calc } from '../core/calc';
import { DataService } from '../core/data.service';
import { DEFAULT_SETTINGS, SETTING_GROUPS, SettingField } from '../core/settings';
import { WfmService } from '../core/wfm.service';

interface Person { name: string; email: string; enabled: boolean; types: string[]; minSeverity: 'warn' | 'bad'; dailySummary: boolean }

@Component({
  selector: 'app-settings',
  template: `
  <section id="view-settings" data-company="exahtech" aria-label="Settings">
    <div class="panel">
      <h2>Targets and thresholds</h2>
      <p class="sub">
        These decide when something shows as at risk or raises an alert. They apply to everyone.
        @if (!auth.canManage()) { <strong>You can look at them, but only a manager or an administrator can change them.</strong> }
      </p>
      @if (message().text) { <p class="msg" [class]="'msg ' + message().kind" role="status">{{ message().text }}</p> }
      <div class="settings-actions">
        <button type="button" class="btn" id="saveSettings" [disabled]="!auth.canManage() || !dirty() || busy() || hasProblems()" (click)="save()">{{ busy() ? 'Saving…' : 'Save changes' }}</button>
        <button type="button" class="btn ghost" [disabled]="!dirty() || busy()" (click)="discard()">Discard changes</button>
        <button type="button" class="btn ghost" [disabled]="!auth.canManage() || busy() || atDefaults()" (click)="resetAll()">Reset everything to the defaults</button>
      </div>
    </div>

    @for (g of groups; track g.title) {
      <div class="panel block">
        <h2>{{ g.title }}</h2>
        <p class="sub">{{ g.about }}</p>
        <div class="settings-grid">
          @for (f of g.fields; track f.key) {
            <div class="setting" [class.changed]="isChanged(f)">
              <label [for]="'set-' + f.key">{{ f.label }}</label>
              <div class="setting-input">
                <input [id]="'set-' + f.key" type="number" inputmode="decimal" [min]="f.min" [max]="f.max" [step]="f.step"
                       [value]="values()[f.key]" [disabled]="!auth.canManage() || busy()" (input)="edit(f, $any($event.target).value)"
                       [attr.aria-invalid]="problem(f) ? 'true' : null" [attr.aria-describedby]="'help-' + f.key">
                <span class="unit">{{ f.unit }}</span>
              </div>
              <p class="help" [id]="'help-' + f.key">
                @if (problem(f); as p) { <span class="problem">{{ p }}</span> } @else { {{ f.help }} }
                <span class="default">Default {{ defaults[f.key] }}</span>
              </p>
            </div>
          }
        </div>
      </div>
    }

    @if (auth.canManage()) {
      <div class="panel block" id="email-alerts">
        <h2>Email alerts</h2>
        <p class="sub">
          Who is emailed when a new alert appears, and who gets the short summary each morning at {{ summaryTime() }}.
          Alerts you have snoozed or marked as handled are not sent.
          @if (!mailReady()) { <strong>Email is not set up on the server yet, so nothing is sent. Ask whoever runs the server to add the email account to backend/.env.</strong> }
        </p>
        @if (mailMsg().text) { <p class="msg" [class]="'msg ' + mailMsg().kind" role="status">{{ mailMsg().text }}</p> }
        @for (r of people(); track $index; let i = $index) {
          <div class="setting" style="margin-bottom:14px">
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              <input type="text" placeholder="Name" [value]="r.name" [attr.aria-label]="'Name of person ' + (i + 1)" (input)="editPerson(i, 'name', $any($event.target).value)">
              <input type="email" placeholder="name@company.com" [value]="r.email" [attr.aria-label]="'Email of person ' + (i + 1)" (input)="editPerson(i, 'email', $any($event.target).value)">
              <label><input type="checkbox" [checked]="r.enabled" (change)="editPerson(i, 'enabled', $any($event.target).checked)"> On</label>
              <label><input type="checkbox" [checked]="r.dailySummary" (change)="editPerson(i, 'dailySummary', $any($event.target).checked)"> Morning summary</label>
              <select [value]="r.minSeverity" aria-label="Which alerts" (change)="editPerson(i, 'minSeverity', $any($event.target).value)">
                <option value="warn" [selected]="r.minSeverity === 'warn'">At risk and action needed</option>
                <option value="bad" [selected]="r.minSeverity === 'bad'">Action needed only</option>
              </select>
              <button type="button" class="btn ghost" (click)="removePerson(i)">Remove</button>
              <button type="button" class="btn ghost" [disabled]="busy() || mailDirty() || !mailReady()" (click)="sendTest(r.email)">Send me a test</button>
            </div>
            <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:6px">
              @for (g of groupList(); track g.key) {
                <label><input type="checkbox" [checked]="r.types.includes(g.key)" (change)="toggleType(i, g.key, $any($event.target).checked)"> {{ g.label }}</label>
              }
            </div>
          </div>
        }
        <div class="settings-actions">
          <button type="button" class="btn ghost" [disabled]="busy()" (click)="addPerson()">Add a person</button>
          <button type="button" class="btn" [disabled]="busy() || !mailDirty()" (click)="saveMail()">{{ busy() ? 'Saving…' : 'Save recipients' }}</button>
          <button type="button" class="btn ghost" [disabled]="busy() || !mailDirty()" (click)="loadMail()">Discard changes</button>
        </div>
      </div>
    }
  </section>`,
})
export class Settings {
  readonly auth = inject(AuthService);
  private api = inject(ApiService);
  private data = inject(DataService);
  private calc = inject(Calc);
  private wfm = inject(WfmService);

  readonly groups = SETTING_GROUPS;
  readonly defaults = DEFAULT_SETTINGS as Record<string, number>;
  readonly busy = signal(false);
  readonly message = signal<{ text: string; kind: string }>({ text: '', kind: '' });

  private saved = computed<Record<string, number>>(() => {
    this.data.version();
    return { ...(this.calc.s as Record<string, number>) };
  });
  /** What is in the boxes now. */
  readonly values = signal<Record<string, number>>({ ...(this.calc.s as Record<string, number>) });

  readonly dirty = computed(() => Object.keys(this.defaults).some((k) => this.values()[k] !== this.saved()[k]));
  readonly atDefaults = computed(() => Object.keys(this.defaults).every((k) => this.saved()[k] === this.defaults[k]));
  readonly hasProblems = computed(() => this.groups.some((g) => g.fields.some((f) => this.problem(f))));

  /* ---------- Email alerts ---------- */
  readonly people = signal<Person[]>([]);
  private savedPeople = signal('[]');
  readonly mailDirty = computed(() => JSON.stringify(this.people()) !== this.savedPeople());
  readonly mailReady = signal(true);
  readonly summaryTime = signal('07:30');
  readonly groupList = signal<{ key: string; label: string }[]>([]);
  readonly mailMsg = signal<{ text: string; kind: string }>({ text: '', kind: '' });

  constructor() {
    if (this.auth.canManage()) void this.loadMail();
  }

  async loadMail() {
    try {
      const [st, list] = await Promise.all([this.api.get('/api/notify/status'), this.api.get('/api/notify/recipients')]);
      if (!st.ok || !list.ok) return;
      const status = await st.json();
      this.mailReady.set(!!status.configured);
      this.summaryTime.set(status.summaryTime);
      this.groupList.set(status.groups);
      const rows: Person[] = await list.json();
      this.people.set(rows);
      this.savedPeople.set(JSON.stringify(rows));
      this.mailMsg.set({ text: '', kind: '' });
    } catch {
      /* the backend is not running: the section stays empty */
    }
  }

  addPerson() { this.people.update((p) => [...p, { name: '', email: '', enabled: true, types: [], minSeverity: 'warn', dailySummary: false }]); }
  removePerson(i: number) { this.people.update((p) => p.filter((_, k) => k !== i)); }
  editPerson(i: number, field: keyof Person, value: unknown) { this.people.update((p) => p.map((r, k) => (k === i ? { ...r, [field]: value } : r))); }
  toggleType(i: number, key: string, on: boolean) {
    this.people.update((p) => p.map((r, k) => (k === i ? { ...r, types: on ? [...new Set([...r.types, key])] : r.types.filter((t) => t !== key) } : r)));
  }

  async saveMail() {
    this.busy.set(true);
    try {
      const res = await this.api.put('/api/notify/recipients', { recipients: this.people() });
      if (!res.ok) { this.mailMsg.set({ text: (await res.json().catch(() => ({}))).error ?? 'Could not save.', kind: 'error' }); return; }
      await this.loadMail();
      this.mailMsg.set({ text: 'Saved. These people will now get the alerts they chose.', kind: 'ok' });
    } catch {
      this.mailMsg.set({ text: 'Cannot reach the server.', kind: 'error' });
    } finally {
      this.busy.set(false);
    }
  }

  async sendTest(email: string) {
    this.busy.set(true);
    try {
      const res = await this.api.post('/api/notify/test', { email });
      this.mailMsg.set(res.ok ? { text: `A test email is on its way to ${email}.`, kind: 'ok' } : { text: (await res.json().catch(() => ({}))).error ?? 'Could not send.', kind: 'error' });
    } catch {
      this.mailMsg.set({ text: 'Cannot reach the server.', kind: 'error' });
    } finally {
      this.busy.set(false);
    }
  }

  isChanged(f: SettingField) { return this.values()[f.key] !== this.saved()[f.key]; }

  problem(f: SettingField): string {
    const v = this.values()[f.key];
    if (v === null || v === undefined || Number.isNaN(v)) return 'Type a number.';
    if (v < f.min || v > f.max) return `Use a number from ${f.min} to ${f.max}.`;
    return '';
  }

  edit(f: SettingField, raw: string) {
    this.message.set({ text: '', kind: '' });
    this.values.update((v) => ({ ...v, [f.key]: raw === '' ? NaN : Number(raw) }));
  }

  discard() { this.values.set({ ...this.saved() }); this.message.set({ text: '', kind: '' }); }

  async save() { await this.write({ ...this.values() }, 'Saved. The dashboard now uses these numbers.'); }
  async resetAll() { await this.write({ ...this.defaults }, 'Everything is back to the defaults.'); }

  private async write(values: Record<string, number>, ok: string) {
    this.busy.set(true);
    try {
      const res = await this.api.put('/api/datasets/SETTINGS', { data: values });
      if (!res.ok) {
        this.message.set({ text: (await res.json().catch(() => ({}))).error ?? 'Could not save.', kind: 'error' });
        return;
      }
      await this.data.refresh();                        // every page redraws with the new thresholds
      if (this.wfm.source() === 'MongoDB' || this.wfm.source() === 'intervals.csv') await this.wfm.loadDefault();
      this.values.set({ ...this.saved() });
      this.message.set({ text: ok, kind: 'ok' });
    } catch {
      this.message.set({ text: 'Cannot reach the server.', kind: 'error' });
    } finally {
      this.busy.set(false);
    }
  }
}
