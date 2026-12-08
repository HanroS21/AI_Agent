import { Component, input } from '@angular/core';

@Component({
  selector: 'span[appPill]',
  host: { '[class]': '"pill " + cls()' },
  template: `{{ text() }}`,
})
export class Pill {
  readonly cls = input.required<string>();
  readonly text = input.required<string>();
}
