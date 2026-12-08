import { Component, computed, input } from '@angular/core';

const W = 820, H = 250, L = 52, R = 90, T = 16, B = 34;

// A line chart for one measure over the last days, with an optional target line.
@Component({
  selector: 'app-trend-chart',
  host: { style: 'display: contents' },
  template: `
    <svg class="chart" width="820" height="250" viewBox="0 0 820 250" role="img" [attr.aria-label]="ariaLabel()">
      @for (g of geo().grid; track g.v) {
        <line class="grid-line" [attr.x1]="52" [attr.x2]="730" [attr.y1]="g.y" [attr.y2]="g.y" />
        <text [attr.x]="42" [attr.y]="g.y + 4" text-anchor="end">{{ g.text }}</text>
      }
      <line class="axis" [attr.x1]="52" [attr.x2]="730" [attr.y1]="216" [attr.y2]="216" />
      @for (x of geo().xlabels; track x.x) { <text [attr.x]="x.x" [attr.y]="238" text-anchor="middle">{{ x.t }}</text> }
      @if (geo().target; as t) {
        <line class="target-line" [attr.x1]="52" [attr.x2]="730" [attr.y1]="t.y" [attr.y2]="t.y" />
        <text class="end-label" [attr.x]="738" [attr.y]="t.y + 4" style="fill: var(--muted)">{{ t.text }}</text>
      }
      <path class="area" [attr.d]="geo().area" [attr.fill]="color()" />
      <path class="line" [attr.d]="geo().d" [attr.stroke]="color()" />
      @for (p of geo().pts; track $index) {
        <circle class="pt" [attr.cx]="p.x" [attr.cy]="p.y" r="4" [attr.fill]="color()"><title>{{ p.title }}</title></circle>
      }
      @if (geo().last; as l) { <text class="end-label" [attr.x]="l.x + 10" [attr.y]="l.y + 4" [style.fill]="color()">{{ l.text }}</text> }
    </svg>`,
})
export class TrendChart {
  readonly values = input.required<number[]>();
  readonly labels = input.required<string[]>();
  readonly target = input<number | null>(null);
  readonly unit = input('');
  readonly decimals = input(0);
  readonly color = input('#F15519');
  readonly ariaLabel = input('Trend over the last days');

  readonly geo = computed(() => {
    const v = this.values();
    const n = v.length;
    const t = this.target();
    const all = t === null ? v : [...v, t];
    let lo = Math.min(...all), hi = Math.max(...all);
    if (hi - lo < 1) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.12;
    lo = Math.max(0, lo - pad);
    hi = hi + pad;
    const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, n - 1);
    const y = (val: number) => H - B - ((val - lo) / (hi - lo)) * (H - T - B);
    const fmt = (val: number) => val.toFixed(this.decimals()) + this.unit();

    const grid = [0, 1, 2, 3].map((k) => { const val = lo + ((hi - lo) / 3) * k; return { v: k, y: y(val), text: val.toFixed(this.decimals()) }; });
    const day = (iso: string) => { const dt = new Date(iso + 'T12:00:00'); return `${dt.getDate()} ${dt.toLocaleDateString('en-GB', { month: 'short' })}`; };
    const xlabels = this.labels().map((iso, i) => ({ i, t: day(iso), x: x(i) })).filter((o) => o.i % 3 === 0 || o.i === n - 1);
    const pts = v.map((val, i) => ({ x: x(i), y: y(val), title: `${day(this.labels()[i])}: ${fmt(val)}` }));
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' ');
    const area = n ? `${d} L${pts[n - 1].x.toFixed(1)} ${H - B} L${pts[0].x.toFixed(1)} ${H - B} Z` : '';
    const last = n ? { x: pts[n - 1].x, y: pts[n - 1].y, text: fmt(v[n - 1]) } : null;
    return { grid, xlabels, pts, d, area, last, target: t === null ? null : { y: y(t), text: `Target ${fmt(t)}` } };
  });
}
