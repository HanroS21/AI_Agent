import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivityRow, AuthService } from '../core/auth.service';
import { TableData, pill } from '../core/models';
import { DataTable } from '../shared/data-table';
import { PasswordForm } from '../shared/password-form';
import { TwoStepPanel } from '../shared/two-step-panel';

const WHAT: Record<string, string> = {
  'login.ok': 'Signed in', 'login.failed': 'Wrong password', 'login.blocked': 'Blocked after too many tries', 'login.twostep_failed': 'Wrong code',
  'login.recovery_code': 'Signed in with a recovery code', 'logout': 'Signed out', 'password.changed': 'Password changed', 'password.change_failed': 'Password change failed',
  '2fa.setup_started': 'Two-step setup started', '2fa.enabled': 'Two-step sign-in turned on', '2fa.disabled': 'Two-step sign-in turned off',
  '2fa.enable_failed': 'Wrong code while turning on two-step', '2fa.disable_failed': 'Failed to turn off two-step',
};

/** A short, readable name for a browser, from its user-agent text. */
export function browserName(agent: string): string {
  const os = /Windows/.test(agent) ? 'Windows' : /Android/.test(agent) ? 'Android' : /iPhone|iPad/.test(agent) ? 'iOS' : /Mac OS/.test(agent) ? 'macOS' : /Linux/.test(agent) ? 'Linux' : '';
  const br = /Edg\//.test(agent) ? 'Edge' : /Chrome\//.test(agent) ? 'Chrome' : /Firefox\//.test(agent) ? 'Firefox' : /Safari\//.test(agent) ? 'Safari' : agent ? 'Other browser' : '';
  return [br, os].filter(Boolean).join(' on ') || 'Unknown';
}

@Component({
  selector: 'app-account',
  imports: [PasswordForm, TwoStepPanel, DataTable],
  template: `
  <section id="view-account" data-company="exahtech" aria-label="Account and security">
    <div class="panel">
      <h2>{{ auth.user()?.displayName }}</h2>
      <p class="sub">{{ auth.user()?.username }} · {{ role() }}</p>
    </div>

    <div class="grid bottom-2">
      <div class="panel">
        <h2>Password</h2>
        <p class="sub">Changing it signs you out of every other browser.</p>
        <app-password-form />
      </div>
      <div class="panel">
        <h2>Two-step sign-in</h2>
        <p class="sub">A code from your phone, as well as your password.</p>
        <app-two-step-panel [required]="requires2fa()" (finished)="reload()" />
      </div>
    </div>

    <div class="panel block">
      <h2>Your recent activity</h2>
      <p class="sub">Sign-ins and security changes on your account. If you see something you did not do, change your password and tell an administrator.</p>
      @if (rows().length) { <div appTable [data]="table()"></div> } @else { <p class="esc-empty">Nothing yet.</p> }
    </div>
  </section>`,
})
export class Account implements OnInit {
  readonly auth = inject(AuthService);
  readonly rows = signal<ActivityRow[]>([]);
  readonly role = computed(() => ({ admin: 'Administrator', manager: 'Manager', viewer: 'Viewer' }[this.auth.user()?.role ?? 'viewer']));
  readonly requires2fa = computed(() => !!this.auth.user()?.twoStepRequired);

  readonly table = computed<TableData>(() => ({
    heads: ['When', 'What', 'Result', 'Browser', 'Address'],
    rows: this.rows().map((r) => [
      new Date(r.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
      { text: WHAT[r.action] ?? r.action, sub: r.detail || undefined },
      r.ok ? pill('ok', 'OK') : pill('bad', 'Failed'),
      browserName(r.userAgent),
      r.ip,
    ]),
  }));

  ngOnInit() { this.reload(); }
  async reload() { this.rows.set(await this.auth.activity()); }
}
