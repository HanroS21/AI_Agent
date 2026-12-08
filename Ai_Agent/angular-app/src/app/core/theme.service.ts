import { Injectable, computed, effect, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark' | 'system';
const KEY = 'exahtech-theme';

// Light, Dark or System. System follows the computer's own setting and changes with it.
// The page also sets data-theme before Angular starts (see index.html), so there is no flash of the wrong colours.
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private query = window.matchMedia('(prefers-color-scheme: dark)');
  private systemDark = signal(this.query.matches);

  readonly mode = signal<ThemeMode>(this.saved());
  /** The colours actually shown: light or dark. */
  readonly resolved = computed<'light' | 'dark'>(() => (this.mode() === 'system' ? (this.systemDark() ? 'dark' : 'light') : (this.mode() as 'light' | 'dark')));

  constructor() {
    this.query.addEventListener('change', (e) => this.systemDark.set(e.matches));
    effect(() => {
      document.documentElement.dataset['theme'] = this.resolved();
    });
    // Printing always uses light colours, so the page stays readable on paper.
    window.addEventListener('beforeprint', () => (document.documentElement.dataset['theme'] = 'light'));
    window.addEventListener('afterprint', () => (document.documentElement.dataset['theme'] = this.resolved()));
  }

  set(mode: ThemeMode) {
    this.mode.set(mode);
    try {
      localStorage.setItem(KEY, mode);
    } catch {
      /* storage can be blocked */
    }
  }

  private saved(): ThemeMode {
    try {
      const v = localStorage.getItem(KEY);
      if (v === 'light' || v === 'dark' || v === 'system') return v;
    } catch {
      /* storage can be blocked */
    }
    return 'system';
  }
}
