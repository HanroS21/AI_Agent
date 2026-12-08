import { Component, input } from '@angular/core';
import { Cell, CellObj, TableData } from '../core/models';
import { CoLogo } from './co-logo';
import { Pill } from './pill';

// <div appTable [data]="..."></div> draws a table. Each cell can be text, or combine a name, a pill, small grey text, tags or a logo.
@Component({
  selector: 'div[appTable]',
  imports: [Pill, CoLogo],
  host: { class: 'tbl-wrap', tabindex: '0' },
  template: `
    <table class="gap-table" [class]="data().extra || ''">
      <thead><tr>@for (h of data().heads; track $index) {<th scope="col">{{ h }}</th>}</tr></thead>
      <tbody>
        @for (row of data().rows; track $index) {
          <tr>
            @for (cell of row; track $index) {
              @let c = obj(cell);
              <td [class]="c.td || ''">
                @if (c.logo) { <app-co-logo [company]="c.logo" size="xs" /> }
                @if (c.tags) {
                  <div class="mods" [class.slim]="c.slim">
                    @for (t of c.tags; track $index) {
                      @if (t.line) { <span class="tag-line" [attr.data-line]="t.line">{{ t.text }}</span> } @else { <span class="tag-mod">{{ t.text }}</span> }
                    }
                  </div>
                }
                @if (c.text !== undefined) {
                  @if (c.href) { <a class="cell-link" [href]="c.href"><strong>{{ c.text }}</strong></a> }
                  @else if (c.strong) { <strong>{{ c.text }}</strong> } @else { {{ c.text }} }
                }
                @if (c.muted) { <span class="muted">{{ c.muted }}</span> }
                @if (c.pill; as p) { <span appPill [cls]="p[0]" [text]="p[1]"></span> }
                @if (c.sub) { <div class="muted cell-sub">{{ c.sub }}</div> }
              </td>
            }
          </tr>
        }
      </tbody>
    </table>`,
})
export class DataTable {
  readonly data = input.required<TableData>();
  obj(c: Cell): CellObj {
    return typeof c === 'string' ? { text: c } : c;
  }
}
