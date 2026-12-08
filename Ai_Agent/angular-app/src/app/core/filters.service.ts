import { Injectable, signal } from '@angular/core';

// The Agents page filters. They live in the bar under the page title, so the page and the bar share them here.
@Injectable({ providedIn: 'root' })
export class FiltersService {
  readonly status = signal('all');
  readonly type = signal('all');
  readonly query = signal('');
}
