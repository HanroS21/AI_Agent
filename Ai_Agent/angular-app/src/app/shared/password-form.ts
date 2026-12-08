import { Component, inject, output, signal } from '@angular/core';
import { AuthService } from '../core/auth.service';

// Change your password. Used on the account page and on the first sign-in, when a made-up password must be replaced.
@Component({
  selector: 'app-password-form',
  template: `
    <form class="stack-form" (submit)="submit($event)" novalidate>
      <label for="pwCurrent">{{ currentLabel() }}</label>
      <input id="pwCurrent" name="current" [type]="show() ? 'text' : 'password'" autocomplete="current-password" required
             [value]="current()" (input)="current.set($any($event.target).value)" [disabled]="busy()">

      <label for="pwNew">New password</label>
      <input id="pwNew" name="new" [type]="show() ? 'text' : 'password'" autocomplete="new-password" required aria-describedby="pwRules"
             [value]="next()" (input)="next.set($any($event.target).value)" [disabled]="busy()">

      <label for="pwConfirm">Type the new password again</label>
      <input id="pwConfirm" name="confirm" [type]="show() ? 'text' : 'password'" autocomplete="new-password" required
             [value]="confirm()" (input)="confirm.set($any($event.target).value)" [disabled]="busy()">

      <p class="rules" id="pwRules">At least 12 characters. A few random words joined together works well. It cannot be a common password, a run of keys like 12345678, or contain your name or username.</p>

      <label class="check"><input type="checkbox" [checked]="show()" (change)="show.set($any($event.target).checked)"> Show the passwords</label>

      @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }
      @if (ok()) { <p class="form-ok" role="status">Your password is changed.</p> }

      <button type="submit" class="btn" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Change password' }}</button>
    </form>`,
})
export class PasswordForm {
  private auth = inject(AuthService);
  /** Fires after the password has been changed. */
  readonly done = output<void>();

  readonly current = signal('');
  readonly next = signal('');
  readonly confirm = signal('');
  readonly show = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly ok = signal(false);

  currentLabel() { return this.auth.restrictions().changePassword ? 'The password you were given' : 'Current password'; }

  async submit(e: Event) {
    e.preventDefault();
    this.ok.set(false);
    if (!this.current() || !this.next()) return this.error.set('Fill in all the boxes.');
    if (this.next() !== this.confirm()) return this.error.set('The two new passwords are not the same.');
    if (this.next().length < 12) return this.error.set('Use at least 12 characters.');
    this.busy.set(true);
    this.error.set('');
    const problem = await this.auth.changePassword(this.current(), this.next());
    this.busy.set(false);
    if (problem) return this.error.set(problem);
    this.current.set(''); this.next.set(''); this.confirm.set('');
    this.ok.set(true);
    this.done.emit();
  }
}
