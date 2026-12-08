import { AfterViewInit, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { AuthService } from './core/auth.service';

// The sign-in screen. Nothing else on the site can be reached until this succeeds.
@Component({
  selector: 'app-login',
  template: `
    <main class="login-screen" id="main">
      <form class="login-card" (submit)="submit($event)" novalidate>
        <img class="login-logo" src="exahtech.png" width="252" height="30" alt="ExAhTech">
        @if (auth.challenge()) {
          <h1>Enter your code</h1>
          <p class="login-sub">{{ useRecovery() ? 'Type one of your recovery codes. Each works once.' : 'Open your authenticator app and type the 6-digit code for ExAhTech.' }}</p>
        } @else {
          <h1>Sign in</h1>
          <p class="login-sub">Operations dashboard for ExAhTech. Use the account your administrator gave you.</p>
        }

        @if (auth.serverDown()) {
          <p class="login-error" role="alert">Cannot reach the server. Check that the backend is running, then try again.</p>
        } @else if (error()) {
          <p class="login-error" role="alert">{{ error() }}</p>
        }

        @if (auth.challenge()) {
          <label for="loginCode">{{ useRecovery() ? 'Recovery code' : 'Code from your app' }}</label>
          <input #codeBox id="loginCode" name="code" type="text" [attr.inputmode]="useRecovery() ? 'text' : 'numeric'" autocomplete="one-time-code"
                 autocapitalize="none" spellcheck="false" required [value]="code()" (input)="code.set($any($event.target).value)" [disabled]="busy()">
          <button type="submit" class="btn login-submit" [disabled]="busy()">{{ busy() ? 'Checking…' : 'Sign in' }}</button>
          <p class="login-foot">
            <button type="button" class="link-go" (click)="toggleRecovery()">{{ useRecovery() ? 'Use the code from my app instead' : 'I cannot use my app: use a recovery code' }}</button>
            ·
            <button type="button" class="link-go" (click)="back()">Back</button>
          </p>
        } @else {
        <label for="loginUser">Username</label>
        <input #user id="loginUser" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required
               [value]="username()" (input)="username.set($any($event.target).value)" [disabled]="busy()">

        <label for="loginPass">Password</label>
        <div class="login-pass">
          <input id="loginPass" name="password" [type]="show() ? 'text' : 'password'" autocomplete="current-password" required
                 [value]="password()" (input)="password.set($any($event.target).value)" [disabled]="busy()">
          <button type="button" class="login-eye" (click)="show.set(!show())" [attr.aria-pressed]="show()" [attr.aria-label]="show() ? 'Hide password' : 'Show password'">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              @if (show()) { <path d="M3 3l18 18M10.6 6.2A9.6 9.6 0 0 1 12 6c5 0 8.5 4 9.5 6a12 12 0 0 1-2.6 3.3M6.3 7.7A12.5 12.5 0 0 0 2.5 12c1 2 4.5 6 9.5 6 1.4 0 2.7-.3 3.8-.8M9.9 9.9a3 3 0 0 0 4.2 4.2"/> }
              @else { <path d="M2.5 12C3.5 10 7 6 12 6s8.5 4 9.5 6c-1 2-4.5 6-9.5 6s-8.5-4-9.5-6z"/><circle cx="12" cy="12" r="3"/> }
            </svg>
          </button>
        </div>

        <button type="submit" class="btn login-submit" [disabled]="busy()">{{ busy() ? 'Signing in…' : 'Sign in' }}</button>
        <p class="login-foot">You are signed out after 8 hours without activity. Too many wrong tries pause sign-in for 15 minutes.</p>
        }
      </form>
    </main>`,
})
export class Login implements AfterViewInit {
  readonly auth = inject(AuthService);
  readonly username = signal('');
  readonly password = signal('');
  readonly show = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly code = signal('');
  readonly useRecovery = signal(false);
  private userInput = viewChild<ElementRef<HTMLInputElement>>('user');
  private codeInput = viewChild<ElementRef<HTMLInputElement>>('codeBox');

  ngAfterViewInit() {
    this.userInput()?.nativeElement.focus();
  }

  toggleRecovery() { this.useRecovery.update((v) => !v); this.code.set(''); this.error.set(''); setTimeout(() => this.codeInput()?.nativeElement.focus()); }
  back() { this.auth.cancelTwoStep(); this.code.set(''); this.error.set(''); this.useRecovery.set(false); }

  async submit(e: Event) {
    e.preventDefault();
    if (this.busy()) return;
    if (this.auth.challenge()) return this.submitCode();
    if (!this.username().trim() || !this.password()) {
      this.error.set('Type your username and password.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    const problem = await this.auth.login(this.username().trim(), this.password());
    this.busy.set(false);
    if (problem) {
      this.error.set(problem);
      this.password.set('');
    } else if (this.auth.challenge()) {
      setTimeout(() => this.codeInput()?.nativeElement.focus());   // the code box has just appeared
    }
  }

  private async submitCode() {
    if (!this.code().trim()) { this.error.set('Type the code.'); return; }
    this.busy.set(true);
    this.error.set('');
    const problem = await this.auth.loginTwoStep(this.useRecovery() ? { recoveryCode: this.code() } : { code: this.code() });
    this.busy.set(false);
    if (problem) { this.error.set(problem); this.code.set(''); setTimeout(() => this.codeInput()?.nativeElement.focus()); }
  }
}
