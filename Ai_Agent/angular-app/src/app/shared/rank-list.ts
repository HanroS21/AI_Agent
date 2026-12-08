import { Component, input } from '@angular/core';
import { RankItem } from '../core/models';
import { Bar } from './bar';

// <ul appRank [items]="..."></ul> draws a list of bars with a name on the left and a value on the right.
@Component({
  selector: 'ul[appRank]',
  imports: [Bar],
  host: { class: 'rank' },
  template: `
    @for (r of items(); track r.name) {
      <li>
        <span class="rank-name">@if (r.dot) {<span class="dot" [style.background]="r.dot"></span>}{{ r.name }}@if (r.sub) {<small>{{ r.sub }}</small>}</span>
        <div class="rank-bar" role="progressbar" [attr.aria-label]="r.name" [attr.aria-valuenow]="Math.round(r.w)" aria-valuemin="0" aria-valuemax="100">
          <i [appBar]="r.w" [style.background]="r.color"></i>
        </div>
        <span class="rank-val">{{ r.val }}@if (r.valSub) {<small>{{ r.valSub }}</small>}</span>
      </li>
    }`,
})
export class RankList {
  readonly items = input.required<RankItem[]>();
  protected readonly Math = Math;
}
