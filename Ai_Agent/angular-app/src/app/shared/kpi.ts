import { Component, input } from '@angular/core';
import { KpiItem } from '../core/models';

// <div appKpi [item]="..."></div> draws one summary tile.
@Component({
  selector: 'div[appKpi]',
  host: { class: 'kpi', '[class.alert]': 'item().alert' },
  template: `<span>{{ item().label }}</span><b>{{ item().value }}<small>{{ item().unit }}</small></b>@if (item().note) {<em>{{ item().note }}</em>}@if (item().trend; as t) {<span class="trend" [class]="'trend ' + t.tone"><span aria-hidden="true">{{ t.dir === 'up' ? '▲' : t.dir === 'down' ? '▼' : '■' }}</span> {{ t.text }}<span class="sr-only">{{ t.dir === 'up' ? ', up' : t.dir === 'down' ? ', down' : '' }}, {{ t.tone === 'good' ? 'better' : t.tone === 'bad' ? 'worse' : 'steady' }}</span></span>}`,
})
export class Kpi {
  readonly item = input.required<KpiItem>();
}
