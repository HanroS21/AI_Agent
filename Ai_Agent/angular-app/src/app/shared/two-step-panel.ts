import { Component, computed, inject, input, output, signal } from '@angular/core';
import { AuthService, TwoStepSetup } from '../core/auth.service';

// Set up or turn off two-step sign-in (an authenticator app on your phone). Shows the recovery codes once, right after setup.
@Component({
  selector: 'app-two-step-panel',
  template: `
    @if (codes().length) {
      <div class="recovery">
        <h3>Save your recovery codes</h3>
        <p>If you lose your phone, each of these codes lets you sign in once. They are shown <strong>only now</strong>. Keep them somewhere safe, such as a password manager.</p>
        <ul class="code-list">@for (c of codes(); track c) { <li>{{ c }}</li> }</ul>
        <div class="row-actions">
          <button type="button" class="btn ghost small" (click)="copy()">{{ copied() ? 'Copied' : 'Copy' }}</button>
          <button type="button" class="btn ghost small" (click)="download()">Download as a text file</button>
        </div>
        <label class="check"><input type="checkbox" [checked]="saved()" (change)="saved.set($any($event.target).checked)"> I have saved these codes</label>
        <button type="button" class="btn" [disabled]="!saved()" (click)="finish()">Continue</button>
      </div>
    } @else if (setup(); as s) {
      <div class="setup">
        <ol class="steps">
          <li>Install an authenticator app on your phone, such as Microsoft Authenticator, Google Authenticator or Authy.</li>
          <li>In the app, add an account and scan this picture. If you cannot scan it, type the key under it.</li>
        </ol>
        <img class="qr" [src]="s.qrImage" width="220" height="220" alt="QR code for the authenticator app">
        <p class="key">Key: <code>{{ s.secret }}</code></p>
        <form class="stack-form" (submit)="enable($event)" novalidate>
          <label for="tsCode">3. Type the 6-digit code the app shows now</label>
          <input id="tsCode" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required
                 [value]="code()" (input)="code.set($any($event.target).value)" [disabled]="busy()">
          @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }
          <div class="row-actions">
            <button type="submit" class="btn" [disabled]="busy()">{{ busy() ? 'Checking…' : 'Turn on' }}</button>
            @if (!required()) { <button type="button" class="btn ghost" (click)="cancel()">Cancel</button> }
          </div>
        </form>
      </div>
    } @else if (auth.user()?.twoStep) {
      <p class="status-line"><span class="pill ok">On</span> Signing in needs your password and a code from your authenticator app.</p>
      @if (required()) {
        <p class="muted">Your role must use two-step sign-in, so it cannot be turned off.</p>
      } @else {
        <details class="turn-off">
          <summary>Turn two-step sign-in off</summary>
          <form class="stack-form" (submit)="disable($event)" novalidate>
            <label for="tsOffPw">Your password</label>
            <input id="tsOffPw" type="password" autocomplete="current-password" required [value]="offPassword()" (input)="offPassword.set($any($event.target).value)" [disabled]="busy()">
            <label for="tsOffCode">A current code from your app</label>
            <input id="tsOffCode" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required [value]="code()" (input)="code.set($any($event.target).value)" [disabled]="busy()">
            @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }
            <button type="submit" class="btn ghost" [disabled]="busy()">Turn off</button>
          </form>
        </details>
      }
    } @else {
      <p class="status-line"><span class="pill plain">Off</span> Signing in needs only your password.</p>
      <p>Two-step sign-in adds a 6-digit code from your phone, so a stolen or guessed password is not enough to get in.</p>
      @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }
      <button type="button" class="btn" [disabled]="busy()" (click)="start()">Set up two-step sign-in</button>
    }`,
})
export class TwoStepPanel {
  readonly auth = inject(AuthService);
  /** True when the person's role must use two-step sign-in (it cannot be turned off, and the setup cannot be cancelled). */
  readonly required = input(false);
  /** Fires when everything is done, including saving the recovery codes. */
  readonly finished = output<void>();

  readonly setup = signal<TwoStepSetup | null>(null);
  readonly codes = signal<string[]>([]);
  readonly code = signal('');
  readonly offPassword = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly saved = signal(false);
  readonly copied = signal(false);
  readonly text = computed(() => `ExAhTech recovery codes for ${this.auth.user()?.username}\n\n${this.codes().join('\n')}\n\nEach code works once.\n`);

  async start() {
    this.busy.set(true); this.error.set('');
    const r = await this.auth.startTwoStep();
    this.busy.set(false);
    if (typeof r === 'string') this.error.set(r); else this.setup.set(r);
  }

  cancel() { this.setup.set(null); this.code.set(''); this.error.set(''); }

  async enable(e: Event) {
    e.preventDefault();
    this.busy.set(true); this.error.set('');
    const r = await this.auth.enableTwoStep(this.code());
    this.busy.set(false);
    if (typeof r === 'string') { this.error.set(r); return; }
    this.setup.set(null); this.code.set('');
    this.codes.set(r.recoveryCodes);
  }

  async disable(e: Event) {
    e.preventDefault();
    this.busy.set(true); this.error.set('');
    const r = await this.auth.disableTwoStep(this.offPassword(), this.code());
    this.busy.set(false);
    if (r) this.error.set(r); else { this.offPassword.set(''); this.code.set(''); }
  }

  async copy() {
    try { await navigator.clipboard.writeText(this.text()); this.copied.set(true); } catch { this.error.set('Could not copy. Select the codes and copy them by hand.'); }
  }

  download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([this.text()], { type: 'text/plain' }));
    a.download = 'exahtech-recovery-codes.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async finish() {
    this.codes.set([]);
    await this.auth.completeSetup();
    this.finished.emit();
  }
}
