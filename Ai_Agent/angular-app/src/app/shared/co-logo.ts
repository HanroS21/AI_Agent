import { Component, computed, inject, input } from '@angular/core';
import { DataService } from '../core/data.service';

const FILES: Record<string, string> = { exahtech: 'exahtech.png', aheeva: 'aheeva.png', bulltech: 'bulltech.png', exodus: 'exodus.png' };

// The real logo of ExAhTech, Aheeva, BullTech or Exodus AI. The name stays in the alt text for screen readers.
@Component({
  selector: 'app-co-logo',
  host: { style: 'display: contents' },
  template: `<img [class]="'co-logo ' + size()" [attr.data-co]="company()" [src]="file()" [alt]="alt()">`,
})
export class CoLogo {
  readonly company = input.required<string>();
  readonly size = input('sm');
  private data = inject(DataService);
  readonly file = computed(() => FILES[this.company()]);
  readonly alt = computed(() => (this.company() === 'exodus' ? 'Exodus AI' : this.data.d.COMPANIES[this.company()].name));
}
