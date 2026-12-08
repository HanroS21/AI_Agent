import { Component, computed, inject } from '@angular/core';
import { DataService } from '../core/data.service';
import { FiltersService } from '../core/filters.service';
import { LABEL, ORDER } from '../core/nav';
import { fmtHour } from '../core/util';

@Component({
  selector: 'app-roster',
  template: `
  <section id="view-roster" data-company="aheeva" aria-label="Agents">
    <div class="roster-panel">
      <div class="head" aria-hidden="true">
        <div>Agent</div>
        <div>Status</div>
        <div>Skill, channels and clients</div>
        <div>Today</div>
      </div>
      <div id="roster" aria-label="Agent roster">
        @for (a of list(); track a.id) {
          <article class="agent">
            <div class="who">
              <h2>{{ a.name }}<span [class]="'tag ' + a.type">{{ a.type === 'ai' ? 'AI' : 'Human' }}</span></h2>
              <div class="code">{{ a.id }}</div>
            </div>
            <div class="status" [attr.data-s]="a.status">
              <span class="dot" style="background: currentColor"></span>
              <span>{{ label[a.status] }}<small>{{ sub(a) }}</small></span>
            </div>
            <div class="meta"><b>{{ a.skill }}</b><br>{{ a.channels.join(', ') }}<br>{{ clients(a) }}</div>
            <div class="today">
              <div>{{ a.today }} <span>contacts today</span></div>
              <div>QA {{ a.qa }} · FCR {{ a.fcr }}%</div>
              <div>AHT {{ a.aht }} min@if (a.type === 'ai') { · containment {{ a.containment }}% }</div>
              @if (a.type === 'ai') {
                <div>24/7 capacity · occupancy {{ a.occupancy }}%</div>
              } @else {
                <div>Shift {{ hour(a.shift[0]) }}–{{ hour(a.shift[1]) }} · {{ a.contracted }} h/week</div>
                <div>Adherence {{ a.adherence }}% · occupancy {{ a.occupancy }}% · shrinkage {{ a.shrinkage }}%</div>
              }
            </div>
          </article>
        }
      </div>
      @if (!list().length) { <p class="none" id="none">No agents match those filters.</p> }
    </div>
  </section>`,
})
export class Roster {
  private data = inject(DataService);
  private filters = inject(FiltersService);
  readonly label = LABEL;
  readonly hour = fmtHour;

  readonly list = computed(() => {
    this.data.version(); // redraw when the lists are reloaded
    const d = this.data.d;
    const q = this.filters.query().trim().toLowerCase();
    const status = this.filters.status();
    const type = this.filters.type();
    return (d.AGENTS as any[])
      .filter((a) => {
        if (status !== 'all' && a.status !== status) return false;
        if (type !== 'all' && a.type !== type) return false;
        if (!q) return true;
        return [a.name, a.skill, a.channels.join(' '), a.clients.map(d.clientName).join(' '), a.type === 'ai' ? 'AI' : 'human'].join(' ').toLowerCase().includes(q);
      })
      .sort((x, y) => ORDER.indexOf(x.status) - ORDER.indexOf(y.status));
  });

  clients(a: any) { return a.clients.map((id: string) => this.data.d.clientName(id)).join(', '); }
  sub(a: any) {
    return a.status === 'handling' ? a.today + ' contacts so far' : a.status === 'available' ? 'Ready for contacts' : a.status === 'paused' ? 'On break' : 'Signed out';
  }
}

