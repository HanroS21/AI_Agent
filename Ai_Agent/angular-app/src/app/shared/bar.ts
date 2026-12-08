import { Directive, ElementRef, effect, inject, input } from '@angular/core';

// A bar that grows from empty to its value when it appears. Put it on the <i> inside .rank-bar or .sl-track.
@Directive({ selector: 'i[appBar]' })
export class Bar {
  readonly appBar = input.required<number>();
  private el = inject<ElementRef<HTMLElement>>(ElementRef);
  private first = true;

  constructor() {
    effect(() => {
      const w = Math.min(100, Math.max(0, this.appBar()));
      if (this.first) {
        this.first = false;
        requestAnimationFrame(() => requestAnimationFrame(() => (this.el.nativeElement.style.width = w + '%')));
      } else {
        this.el.nativeElement.style.width = w + '%';
      }
    });
  }
}
