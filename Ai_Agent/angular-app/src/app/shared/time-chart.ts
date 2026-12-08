import { Component, computed, inject, input } from '@angular/core';
import { WfmService } from '../core/wfm.service';

export interface ChartLine { label: string; color: string; dashed?: boolean; values: (number | null)[] }

const W = 820, H = 360, L = 48, R = 110, T = 16, B = 36;

// A line chart over the day's 15-minute intervals, drawn as SVG.
@Component({
  selector: 'app-time-chart',
  host: { style: 'display: contents' },
  template: `
    <svg class="chart" width="820" height="360" viewBox="0 0 820 360" role="img" [attr.aria-label]="ariaLabel()">
      @for (g of geo().grid; track g.v) {
        <line class="grid-line" [attr.x1]="48" [attr.x2]="710" [attr.y1]="g.y" [attr.y2]="g.y" />
        <text [attr.x]="38" [attr.y]="g.y + 4" text-anchor="end">{{ g.v }}</text>
      }
      <line class="axis" [attr.x1]="48" [attr.x2]="710" [attr.y1]="324" [attr.y2]="324" />
      @for (x of geo().xlabels; track x.t + x.x) { <text [attr.x]="x.x" [attr.y]="348" text-anchor="middle">{{ x.t }}</text> }
      @if (geo().now; as n) {
        <line class="now" [attr.x1]="n.x" [attr.x2]="n.x" [attr.y1]="16" [attr.y2]="324" />
        <text [attr.x]="n.x + 6" [attr.y]="28">now</text>
      }
      @for (s of geo().series; track s.label) {
        <path class="line" [attr.d]="s.d" [attr.stroke]="s.color" [attr.stroke-dasharray]="s.dashed ? '6 4' : null" />
      }
      @for (l of geo().labels; track l.text) {
        <text class="end-label" [attr.x]="l.x" [attr.y]="l.y" [style.fill]="l.color">{{ l.text }}</text>
      }
    </svg>`,
})
export class TimeChart {
  readonly lines = input.required<ChartLine[]>();
  readonly ariaLabel = input('Chart per interval');
  private wfm = inject(WfmService);

  readonly geo = computed(() => {
    const intervals = this.wfm.intervals();
    this.wfm.viewTz(); // redraw the time labels when the zone changes
    const lines = this.lines();
    const n = intervals.length;
    const vals = lines.flatMap((l) => l.values).filter((v): v is number => v !== null);
    // Round up to a multiple of 4 so the four gridline steps are whole numbers.
    const max = Math.max(4, Math.ceil(Math.max(0, ...vals) / 4) * 4);
    const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, n - 1);
    const y = (v: number) => H - B - (v / max) * (H - T - B);

    const grid = [0, 1, 2, 3, 4].map((k) => ({ v: Math.round((max / 4) * k), y: y((max / 4) * k) }));
    const xlabels = intervals.map((iv, i) => ({ iv, i })).filter((o) => o.i % 8 === 0).map((o) => ({ x: x(o.i), t: this.wfm.shiftTime(o.iv.time) }));

    let last = -1;
    intervals.forEach((iv, i) => { if (iv.actual !== null) last = i; });
    const now = last >= 0 ? { x: x(last) } : null;

    const labels: { x: number; y: number; color: string; text: string }[] = [];
    const series = lines.map((l) => {
      const pts = l.values.map((v, i) => (v === null ? null : [x(i), y(v)])).filter((p): p is number[] => p !== null);
      if (!pts.length) return { label: l.label, color: l.color, dashed: l.dashed, d: '' };
      const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
      const end = pts[pts.length - 1];
      labels.push({ x: end[0] + 10, y: end[1] + 4, color: l.color, text: l.label });
      return { label: l.label, color: l.color, dashed: l.dashed, d };
    });
    // Lines that end at the same height would print their labels on top of each other, so push neighbours apart.
    labels.sort((a, b) => a.y - b.y);
    for (let k = 1; k < labels.length; k++) if (labels[k].y - labels[k - 1].y < 14) labels[k].y = labels[k - 1].y + 14;

    return { grid, xlabels, now, series, labels };
  });
}
