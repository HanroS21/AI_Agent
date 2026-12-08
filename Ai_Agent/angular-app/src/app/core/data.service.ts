import { Injectable, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import { createData } from './sample-data';

// Loads the lists from the MongoDB API. If the backend is not running, the sample lists are used instead.
@Injectable({ providedIn: 'root' })
export class DataService {
  private api = inject(ApiService);
  /** All lists: CLIENTS, AGENTS, SYSTEMS and so on. Ready once init() has finished. */
  d: any = createData({});
  /** True when the backend answered. Intervals are only saved when it did. */
  apiOnline = false;
  readonly source = signal('Sample data');
  /** Goes up every time the lists are replaced, so pages know to redraw. */
  readonly version = signal(0);
  /** The time the lists were last loaded, as HH:MM. */
  readonly updated = signal('');

  private async fetchLists(): Promise<any | null> {
    const res = await this.api.get('/api/datasets');
    return res.ok ? res.json() : null;
  }

  async init(): Promise<void> {
    let remote: any = {};
    try {
      const data = await this.fetchLists();
      if (data) {
        this.apiOnline = true;
        if (Object.keys(data).length) remote = data; // an empty database falls back to the samples
      }
    } catch {
      /* no backend: sample data */
    }
    this.d = createData(remote);
    this.source.set(Object.keys(remote).length ? 'MongoDB' : 'Sample data');
    this.stamp();
  }

  /** Reads the lists again, so edits made in MongoDB show up without reloading the page. */
  async refresh(): Promise<boolean> {
    if (!this.apiOnline) return false;
    try {
      const data = await this.fetchLists();
      if (!data || !Object.keys(data).length) return false;
      this.d = createData(data);
      this.source.set('MongoDB');
      this.version.update((n) => n + 1);
      this.stamp();
      return true;
    } catch {
      return false; // keep showing what we have
    }
  }

  private stamp() {
    this.updated.set(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
  }
}
