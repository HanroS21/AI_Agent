import { Injectable, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import { AlertItem } from './models';

export interface AlertState { key: string; status: 'snoozed' | 'handled'; until?: string; byName?: string; at?: string }
export type AlertAction = 'snooze' | 'handled' | 'reopen';

// Alerts that someone has snoozed or marked as handled. The list is kept on the server, so everyone sees the same thing.
@Injectable({ providedIn: 'root' })
export class AlertsService {
  private api = inject(ApiService);

  readonly states = signal<Record<string, AlertState>>({});
  readonly error = signal('');

  /** A stable name for an alert, so it is recognised again after a refresh. */
  key(a: Pick<AlertItem, 'area' | 'who' | 'id'>): string {
    return a.id ? `${a.area}|${a.who}|${a.id}` : `${a.area}|${a.who}`;
  }

  async load(): Promise<void> {
    try {
      const res = await this.api.get('/api/alerts');
      if (!res.ok) return;
      const rows: AlertState[] = await res.json();
      this.states.set(Object.fromEntries(rows.map((r) => [r.key, r])));
    } catch {
      /* keep what we have */
    }
  }

  /** The state of an alert right now: a snooze that has run out no longer counts. */
  stateOf(a: Pick<AlertItem, 'area' | 'who' | 'id'>): AlertState | undefined {
    const s = this.states()[this.key(a)];
    if (!s) return undefined;
    if (s.status === 'snoozed' && (!s.until || new Date(s.until).getTime() <= Date.now())) return undefined;
    return s;
  }

  async act(a: Pick<AlertItem, 'area' | 'who' | 'id'>, action: AlertAction, until?: Date): Promise<boolean> {
    this.error.set('');
    try {
      const res = await this.api.put('/api/alerts', { key: this.key(a), action, until: until?.toISOString(), area: a.area, who: a.who });
      if (!res.ok) {
        this.error.set((await res.json().catch(() => ({}))).error ?? 'Could not save that.');
        return false;
      }
      await this.load();
      return true;
    } catch {
      this.error.set('Cannot reach the server.');
      return false;
    }
  }
}
