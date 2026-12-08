import { Component, inject } from '@angular/core';
import { AuthService } from './core/auth.service';
import { PasswordForm } from './shared/password-form';
import { TwoStepPanel } from './shared/two-step-panel';

// Shown after signing in when something must be done first: a made-up password replaced, and two-step sign-in set up where it is required.
@Component({
  selector: 'app-security-gate',
  imports: [PasswordForm, TwoStepPanel],
  template: `
    <main class="login-screen" id="main">
      <div class="login-card wide">
        <img class="login-logo" src="exahtech.png" width="252" height="30" alt="ExAhTech">
        <p class="login-sub">Signed in as <strong>{{ auth.user()?.displayName }}</strong>.
          <button type="button" class="link-go" (click)="auth.logout()">Sign out</button></p>
        @if (auth.restrictions().changePassword) {
          <h1>Choose your own password</h1>
          <p class="login-sub">The password you were given is only for the first sign-in. Choose one that only you know.</p>
          <app-password-form />
        } @else {
          <h1>Set up two-step sign-in</h1>
          <p class="login-sub">Your role needs a code from your phone as well as your password. It takes a minute.</p>
          <app-two-step-panel [required]="true" />
        }
      </div>
    </main>`,
})
export class SecurityGate {
  readonly auth = inject(AuthService);
}
