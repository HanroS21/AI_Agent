import { Injectable, computed, inject, signal } from '@angular/core';
import { AlertsService } from './alerts.service';
import { ApiService } from './api.service';
import { DataService } from './data.service';
import { WfmService } from './wfm.service';

export type Role = 'admin' | 'manager' | 'viewer';
export interface AuthUser { username: string; displayName: string; role: Role; twoStep: boolean; twoStepRequired: boolean }
export interface Restrictions { changePassword: boolean; setupTwoStep: boolean }
export interface TwoStepSetup { secret: string; otpauthUrl: string; qrImage: string }
export interface ActivityRow { at: string; action: string; ok: boolean; ip: string; userAgent: string; detail: string }

const NONE: Restrictions = { changePassword: false, setupTwoStep: false };

// Who is signed in. The sign-in itself is a cookie that the server sets, so this page never handles a session token.
@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(ApiService);
  private data = inject(DataService);
  private wfm = inject(WfmService);
  private alerts = inject(AlertsService);

  readonly user = signal<AuthUser | null>(null);
  /** What the person must still do before using the dashboard: choose a new password, set up two-step sign-in. */
  readonly restrictions = signal<Restrictions>(NONE);
  /** Set between the password step and the code step of signing in. */
  readonly challenge = signal<string | null>(null);
  /** True once the first "who is signed in" answer has come back. */
  readonly checked = signal(false);
  /** True while the dashboard's data is being fetched after signing in. */
  readonly loading = signal(false);
  readonly serverDown = signal(false);

  readonly needsSetup = computed(() => this.restrictions().changePassword || this.restrictions().setupTwoStep);
  /** Managers and admins can snooze or mark alerts, and change the settings. */
  readonly canManage = computed(() => !this.needsSetup() && (this.user()?.role === 'admin' || this.user()?.role === 'manager'));
  /** Only admins can import intervals, replace lists and read the audit log. */
  readonly isAdmin = computed(() => !this.needsSetup() && this.user()?.role === 'admin');
  readonly initials = computed(() =>
    (this.user()?.displayName ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?');

  constructor() {
    this.api.onUnauthorized = () => { this.user.set(null); this.restrictions.set(NONE); }; // the sign-in ran out: back to the sign-in screen
  }

  private async json(res: Response): Promise<any> {
    return res.json().catch(() => ({}));
  }

  private adopt(body: any) {
    if (body.user) this.user.set(body.user);
    this.restrictions.set(body.restrictions ?? NONE);
  }

  async check(): Promise<void> {
    try {
      const res = await this.api.get('/api/auth/me');
      this.serverDown.set(false);
      const body = res.ok ? await this.json(res) : { user: null };
      if (body.user) { this.adopt(body); } else { this.user.set(null); this.restrictions.set(NONE); }
    } catch {
      this.serverDown.set(true);
      this.user.set(null);
    }
    this.checked.set(true);
  }

  /** Signs in with a password. Returns an error message, or null when it worked (or when a code is needed next: see `challenge`). */
  async login(username: string, password: string): Promise<string | null> {
    try {
      const res = await this.api.post('/api/auth/login', { username, password });
      const body = await this.json(res);
      if (!res.ok) return body.error ?? 'Could not sign in.';
      this.serverDown.set(false);
      if (body.step === 'twostep') { this.challenge.set(body.challenge); return null; }
      await this.finish(body);
      return null;
    } catch {
      this.serverDown.set(true);
      return 'Cannot reach the server. Check that the backend is running.';
    }
  }

  /** The second step: a code from the authenticator app, or a recovery code. */
  async loginTwoStep(input: { code?: string; recoveryCode?: string }): Promise<string | null> {
    try {
      const res = await this.api.post('/api/auth/login/twostep', { challenge: this.challenge(), ...input });
      const body = await this.json(res);
      if (!res.ok) {
        if (body.restart) this.challenge.set(null);
        return body.error ?? 'Could not sign in.';
      }
      this.challenge.set(null);
      await this.finish(body);
      return null;
    } catch {
      return 'Cannot reach the server.';
    }
  }

  cancelTwoStep() { this.challenge.set(null); }

  private async finish(body: any) {
    await this.loadIfReady(body.restrictions ?? NONE);
    this.adopt(body);
  }

  /** The data stays locked on the server until setup is done, so only load it when nothing is left to do. */
  private async loadIfReady(r: Restrictions) {
    if (!r.changePassword && !r.setupTwoStep && !this.loaded) await this.loadAll();
  }

  /** After the password is changed or two-step sign-in is set up: load the dashboard if nothing else is left to do. */
  private async afterSecurityChange(body: any) {
    await this.loadIfReady(body.restrictions ?? NONE);
    this.adopt(body);
  }

  /** Called when the person has finished the last setup step (for example after saving their recovery codes). */
  async completeSetup(): Promise<void> {
    const res = await this.api.get('/api/auth/me');
    const body = res.ok ? await this.json(res) : { user: null };
    if (body.user) { await this.loadIfReady(body.restrictions ?? NONE); this.adopt(body); }
  }

  async changePassword(current: string, next: string): Promise<string | null> {
    const res = await this.api.post('/api/auth/change-password', { current, next });
    const body = await this.json(res);
    if (!res.ok) return body.error ?? 'Could not change the password.';
    await this.afterSecurityChange(body);
    return null;
  }

  async startTwoStep(): Promise<TwoStepSetup | string> {
    const res = await this.api.post('/api/auth/2fa/setup');
    const body = await this.json(res);
    return res.ok ? body : body.error ?? 'Could not start the setup.';
  }

  /** Returns the one-time recovery codes, or an error message. */
  async enableTwoStep(code: string): Promise<{ recoveryCodes: string[] } | string> {
    const res = await this.api.post('/api/auth/2fa/enable', { code });
    const body = await this.json(res);
    if (!res.ok) return body.error ?? 'That code is not right.';
    // The sign-in screen stays up until the person has saved their recovery codes: see completeSetup().
    return { recoveryCodes: body.recoveryCodes };
  }

  async disableTwoStep(password: string, code: string): Promise<string | null> {
    const res = await this.api.post('/api/auth/2fa/disable', { password, code });
    const body = await this.json(res);
    if (!res.ok) return body.error ?? 'Could not turn it off.';
    this.adopt(body);
    return null;
  }

  /** The person's own recent sign-ins and security changes. */
  async activity(): Promise<ActivityRow[]> {
    const res = await this.api.get('/api/auth/activity');
    return res.ok ? res.json() : [];
  }

  async logout(): Promise<void> {
    try {
      await this.api.post('/api/auth/logout');
    } finally {
      location.hash = '';
      location.reload(); // starts fresh, so nothing from this session stays in memory
    }
  }

  private loaded = false;

  /** Fetches everything the dashboard shows. Called after signing in, and at start-up when already signed in. */
  async loadAll(): Promise<void> {
    this.loading.set(true);
    try {
      this.loaded = true;
      await this.data.init();
      await this.wfm.loadDefault();
      await this.alerts.load();
    } finally {
      this.loading.set(false);
    }
  }
}
