import { Injectable, signal } from '@angular/core';
import { timeIn } from './util';

// Ticks every 30 seconds so clocks and "open right now" labels stay current while a page is open.
@Injectable({ providedIn: 'root' })
export class ClockService {
  readonly tick = signal(0);
  readonly sast = signal(timeIn('Africa/Johannesburg'));

  constructor() {
    setInterval(() => {
      this.tick.update((n) => n + 1);
      this.sast.set(timeIn('Africa/Johannesburg'));
    }, 30000);
  }
}
