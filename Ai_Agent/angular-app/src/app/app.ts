import { Component, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { AlertsService } from './core/alerts.service';
import { AuthService } from './core/auth.service';
import { ClockService } from './core/clock.service';
import { DataService } from './core/data.service';
import { ExportService } from './core/export.service';
import { FiltersService } from './core/filters.service';
import { PageService } from './core/page.service';
import { ThemeMode, ThemeService } from './core/theme.service';
import { COLOR, LABEL, NAV, NAV_LOOKUP, ORDER } from './core/nav';
import { WfmService } from './core/wfm.service';
import { Login } from './login';
import { SecurityGate } from './security-gate';
import { CoLogo } from './shared/co-logo';
import { Icon } from './shared/icon';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, CoLogo, Icon, Login, SecurityGate],
  template: `
@if (auth.user() && auth.needsSetup()) {
<app-security-gate />
} @else if (auth.user()) {
<a class="skip" href="#main" (click)="skip($event)">Skip to content</a>

<div class="app" id="app" [class.collapsed]="collapsed()" [class.drawer-open]="drawerOpen()" [attr.data-company]="company()">

  <!-- Left menu. The links are built from the NAV list in core/nav.ts. -->
  <aside class="sidebar" id="sidebar" aria-label="Main menu">
    <div class="sb-head">
      <img class="sb-logo" src="logo.png" width="252" height="69" alt="ExAhTech">
      <svg class="sb-mark" viewBox="0 0 40 40" role="img" aria-label="ExAhTech">
        <path d="M5 33L15 9l10 24M9.5 25h11" fill="none" stroke="#FF7300" stroke-width="5" stroke-linejoin="miter"/>
        <path d="M22 13h15M29.5 13v20" fill="none" stroke="#94C80B" stroke-width="5"/>
      </svg>
      <button type="button" class="sb-toggle" id="sbToggle" [attr.aria-label]="collapsed() ? 'Open menu' : 'Close menu'" [attr.aria-expanded]="!collapsed()" [title]="collapsed() ? 'Open menu' : 'Close menu'" (click)="toggleMenu()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
      </button>
    </div>
    <nav class="sb-nav" id="sbNav" aria-label="Sections">
      @for (g of navShown(); track g.company) {
        <div class="sb-section" [attr.data-company]="g.company">
          <p class="sb-title"><span class="dot" [attr.data-company]="g.company"></span><span class="sb-label"><app-co-logo [company]="g.company" size="sm" /></span></p>
          <ul>
            @for (i of g.items; track i.view) {
              <li>
                <button type="button" class="sb-item" [attr.data-view]="i.view" [title]="i.label" [attr.aria-current]="view() === i.view ? 'page' : null" (click)="go(i.view)">
                  <span class="sb-ico"><app-icon [name]="i.icon" /></span>
                  <span class="sb-text">{{ i.label }}</span>
                </button>
              </li>
            }
          </ul>
        </div>
      }
    </nav>
    <p class="sb-foot">Johannesburg<br><span id="sbClock">{{ clock.sast() }} SAST</span></p>
  </aside>
  <div class="sb-scrim" id="sbScrim" (click)="closeDrawer(true)"></div>

  <div class="content">
    <header class="topbar">
      <button type="button" class="sb-open" id="sbOpen" aria-label="Open menu" [attr.aria-expanded]="drawerOpen()" aria-controls="sidebar" (click)="openDrawer()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
      </button>
      <div class="titles">
        <p class="crumb" id="pageCrumb"><app-co-logo [company]="company()" size="sm" /></p>
        <h1 id="pageTitle" #pageTitle tabindex="-1">{{ pageLabel() }}</h1>
      </div>
      <div class="theme-menu">
        <button type="button" class="theme-btn" id="themeBtn" aria-haspopup="menu" [attr.aria-expanded]="openMenu() === 'theme'" [attr.aria-label]="'Colour mode: ' + currentLabel() + '. Change'" [title]="'Colour mode: ' + currentLabel()" (click)="toggleDropdown('theme')">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            @switch (theme.mode()) {
              @case ('light') { <circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/> }
              @case ('dark') { <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/> }
              @case ('system') { <rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/> }
            }
          </svg>
          <span class="theme-name">{{ currentLabel() }}</span>
          <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
        </button>
        @if (openMenu() === 'theme') {
          <ul class="theme-list" role="menu" aria-label="Colour mode">
            @for (m of themeModes; track m.id) {
              <li role="none">
                <button type="button" role="menuitemradio" [attr.aria-checked]="theme.mode() === m.id" (click)="chooseTheme(m.id)">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    @switch (m.id) {
                      @case ('light') { <circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/> }
                      @case ('dark') { <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/> }
                      @case ('system') { <rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/> }
                    }
                  </svg>
                  <span>{{ m.label }}<small>{{ m.title }}</small></span>
                  @if (theme.mode() === m.id) { <svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg> }
                </button>
              </li>
            }
          </ul>
        }
      </div>
      <div class="theme-menu user-menu">
        <button type="button" class="theme-btn" id="userBtn" aria-haspopup="menu" [attr.aria-expanded]="openMenu() === 'user'" [attr.aria-label]="'Signed in as ' + auth.user()?.displayName + '. Account menu'" (click)="toggleDropdown('user')">
          <span class="avatar" aria-hidden="true">{{ auth.initials() }}</span>
          <span class="theme-name">{{ auth.user()?.displayName }}</span>
          <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
        </button>
        @if (openMenu() === 'user') {
          <ul class="theme-list" role="menu" aria-label="Account">
            <li role="none" class="user-info"><strong>{{ auth.user()?.displayName }}</strong><small>{{ auth.user()?.username }} · {{ roleLabel() }}</small></li>
            <li role="none">
              <button type="button" role="menuitem" (click)="openAccount()">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>
                <span>Account and security</span>
              </button>
            </li>
            <li role="none">
              <button type="button" role="menuitem" (click)="auth.logout()">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M16 8l4 4-4 4M20 12H9"/></svg>
                <span>Sign out</span>
              </button>
            </li>
          </ul>
        }
      </div>
      <div class="avail" aria-live="polite">
        <div class="avail-count" id="availCount">{{ counts().available }}</div>
        <div class="avail-text">
          <strong>agents available</strong>
          <span id="availBreak">of {{ counts().all }} agents · {{ counts().handling }} handling · {{ escalations() }} escalations waiting</span>
          <div class="split" id="split" role="img" aria-label="Agent status split">
            @for (s of order; track s) { <i [style.width.%]="(counts()[s] / counts().all) * 100" [style.background]="color[s]" [title]="label[s] + ': ' + counts()[s]"></i> }
          </div>
        </div>
      </div>
    </header>

    <div class="subbar">
      <span class="stamp" id="stamp">Showing: {{ wfm.source() }}@if (data.updated()) { · updated {{ data.updated() }} }</span>
      @if (view() === 'roster') {
        <div class="tools" id="rosterTools">
          <label class="field-label" for="statusSelect">Status</label>
          <select class="select" id="statusSelect" aria-label="Filter agents by status" (change)="filters.status.set($any($event.target).value)">
            @for (o of statusOptions; track o[0]) { <option [value]="o[0]" [selected]="filters.status() === o[0]">{{ o[1] }}</option> }
          </select>
          <label class="field-label" for="typeSelect">Type</label>
          <select class="select" id="typeSelect" aria-label="Filter agents by type" (change)="filters.type.set($any($event.target).value)">
            @for (o of typeOptions; track o[0]) { <option [value]="o[0]" [selected]="filters.type() === o[0]">{{ o[1] }}</option> }
          </select>
          <input class="search" id="search" type="search" placeholder="Search agents, clients, skills or channels" aria-label="Search agents" [value]="filters.query()" (input)="filters.query.set($any($event.target).value)">
        </div>
      }
      <div class="page-actions">
        @if (exportMsg()) { <span class="stamp" role="status">{{ exportMsg() }}</span> }
        @if (hasTables()) { <button type="button" class="btn ghost small" id="csvDownload" (click)="downloadCsv()">Download tables (CSV)</button> }
        <button type="button" class="btn ghost small" id="printPage" (click)="printPage()">Print or save as PDF</button>
      </div>
    </div>

    <main id="main" #main tabindex="-1">
      <router-outlet />
    </main>

    <footer>Sample data is shown for ExAhTech. Client names and figures are illustrative until you connect your own clients, agents and systems in MongoDB.</footer>
  </div>
</div>
} @else if (auth.checked()) {
<app-login />
}`,
})
export class App {
  private router = inject(Router);
  private titleSvc = inject(Title);
  readonly data = inject(DataService);
  private exporter = inject(ExportService);
  readonly clock = inject(ClockService);
  readonly wfm = inject(WfmService);
  readonly filters = inject(FiltersService);
  readonly theme = inject(ThemeService);
  readonly auth = inject(AuthService);
  private pageSvc = inject(PageService);
  private alerts = inject(AlertsService);
  readonly roleLabel = computed(() => ({ admin: 'Administrator', manager: 'Manager', viewer: 'Viewer' }[this.auth.user()?.role ?? 'viewer']));
  readonly openMenu = signal<'' | 'theme' | 'user'>('');
  readonly currentLabel = computed(() => this.themeModes.find((m) => m.id === this.theme.mode())?.label ?? 'System');
  readonly themeModes: { id: ThemeMode; label: string; title: string }[] = [
    { id: 'light', label: 'Light', title: 'Light colours' },
    { id: 'dark', label: 'Dark', title: 'Dark colours' },
    { id: 'system', label: 'System', title: 'Follow this computer' },
  ];

  readonly statusOptions = [['all', 'All statuses'], ['handling', 'Handling'], ['available', 'Available'], ['paused', 'Paused'], ['offline', 'Offline']];
  readonly typeOptions = [['all', 'AI and human'], ['ai', 'AI agents'], ['human', 'Human agents']];
  readonly nav = NAV;
  /** The menu for this person: the audit log is only for administrators, and the account page is reached from the account menu. */
  readonly navShown = computed(() => this.nav.map((g) => ({ ...g, items: g.items.filter((i) => !i.hidden && (!i.admin || this.auth.isAdmin())) })));
  readonly order = ORDER;
  readonly label = LABEL;
  readonly color = COLOR;

  private pageTitle = viewChild<ElementRef<HTMLElement>>('pageTitle');
  private main = viewChild<ElementRef<HTMLElement>>('main');

  readonly view = signal('overview');
  readonly exportMsg = signal('');
  /** Pages that have no tables to save. */
  readonly hasTables = computed(() => !['live', 'roster'].includes(this.view()));
  readonly collapsed = signal(false);
  readonly drawerOpen = signal(false);
  private narrow = window.matchMedia('(max-width: 900px)');
  private firstNav = true;

  readonly item = computed(() => NAV_LOOKUP[this.view()] ?? NAV_LOOKUP['overview']);
  readonly company = computed(() => this.item().company);
  readonly pageLabel = computed(() => this.pageSvc.title() || this.item().label);

  readonly escalations = computed(() => this.data.d.ESCALATIONS.length);
  readonly counts = computed<any>(() => {
    this.data.version(); // redraw when the lists are reloaded
    const c: Record<string, number> = { all: this.data.d.AGENTS.length, handling: 0, available: 0, paused: 0, offline: 0 };
    this.data.d.AGENTS.forEach((a: any) => c[a.status]++);
    return c;
  });

  constructor() {
    this.router.events.subscribe((e) => {
      if (!(e instanceof NavigationEnd)) return;
      const v = e.urlAfterRedirects.split(/[?#]/)[0].replace(/^\//, '').split('/')[0] || 'overview';
      this.view.set(NAV_LOOKUP[v] ? v : 'overview');
      this.drawerOpen.set(false);
      if (!this.firstNav) {
        window.scrollTo(0, 0);
        // Move focus to the page title so keyboard and screen reader users land at the top of the new page.
        queueMicrotask(() => this.pageTitle()?.nativeElement.focus({ preventScroll: true }));
      }
      this.firstNav = false;
    });

    setInterval(() => this.refresh(), 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.refresh(); });

    // The browser tab's title follows the page, including a client's name on its own page.
    effect(() => {
      if (!this.auth.user()) { this.titleSvc.setTitle('Sign in · ExAhTech'); return; }
      const it = this.item();
      const label = this.pageLabel();
      this.titleSvc.setTitle(it.company === 'exahtech' ? `${label} · ExAhTech` : `${label} · ${this.data.d.COMPANIES[it.company].name} · ExAhTech`);
    });

    // Start collapsed if you closed it last time. With no saved choice, a mid-size screen starts collapsed to leave room for tables.
    try {
      const saved = localStorage.getItem('exahtech-menu');
      if (saved === 'closed') this.collapsed.set(true);
      else if (saved === null && !this.narrow.matches && window.innerWidth < 1180) this.collapsed.set(true);
    } catch {
      /* storage can be blocked */
    }
    effect(() => {
      document.getElementById('app')?.dataset && (document.getElementById('app')!.dataset['company'] = this.company());
    });
  }

  printPage() { window.print(); }

  downloadCsv() {
    const n = this.exporter.downloadCsv(this.main()!.nativeElement, this.view());
    this.exportMsg.set(n ? `Saved ${n} table${n === 1 ? '' : 's'}.` : 'There are no tables on this page.');
    setTimeout(() => this.exportMsg.set(''), 4000);
  }

  /** Reload the lists, so edits made in MongoDB appear without a page reload. */
  private async refresh() {
    if (document.hidden || !this.auth.user() || this.auth.needsSetup()) return;   // nothing to refresh on the sign-in or setup screens
    await this.data.refresh();
    await this.alerts.load();
    if (this.wfm.source() === 'MongoDB') await this.wfm.loadDefault();
  }

  chooseTheme(mode: ThemeMode) {
    this.theme.set(mode);
    this.openMenu.set('');
    document.getElementById('themeBtn')?.focus();
  }

  toggleDropdown(which: 'theme' | 'user') {
    this.openMenu.set(this.openMenu() === which ? '' : which);
  }

  go(view: string) { this.router.navigateByUrl('/' + view); }

  openAccount() { this.openMenu.set(''); this.router.navigateByUrl('/account'); }

  // Desktop: the menu shrinks to a strip of icons. Phone: it slides over the page.
  toggleMenu() {
    if (this.narrow.matches) { this.closeDrawer(true); return; }
    const next = !this.collapsed();
    this.collapsed.set(next);
    try { localStorage.setItem('exahtech-menu', next ? 'closed' : 'open'); } catch { /* storage can be blocked */ }
  }

  // On a phone the menu is a drawer. Opening it moves focus into the menu, and closing it can hand focus back to the button.
  openDrawer() {
    this.drawerOpen.set(true);
    // wait a moment: the drawer is hidden until the page has drawn it open, and a hidden button cannot take focus
    setTimeout(() => (document.querySelector<HTMLElement>('.sb-item[aria-current]') ?? document.querySelector<HTMLElement>('.sb-item'))?.focus(), 60);
  }
  closeDrawer(returnFocus = false) {
    if (!this.drawerOpen()) return;
    this.drawerOpen.set(false);
    if (returnFocus) document.getElementById('sbOpen')?.focus();
  }

  @HostListener('document:keydown.escape') onEscape() {
    if (this.openMenu()) {
      const id = this.openMenu() === 'theme' ? 'themeBtn' : 'userBtn';
      this.openMenu.set('');
      document.getElementById(id)?.focus();
      return;
    }
    this.closeDrawer(true);
  }

  @HostListener('document:click', ['$event']) onDocClick(e: Event) {
    if (this.openMenu() && !(e.target as HTMLElement).closest('.theme-menu')) this.openMenu.set('');
  }

  skip(e: Event) {
    e.preventDefault();
    this.main()?.nativeElement.focus();
  }
}
