import { Injectable, signal } from '@angular/core';

// Lets a page replace the title in the top bar, for example a client's page shows the client's name.
@Injectable({ providedIn: 'root' })
export class PageService {
  readonly title = signal('');
}
