import { TestBed } from '@angular/core/testing';
import { browserName } from '../views/account';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let auth: AuthService;
  beforeEach(() => (auth = TestBed.inject(AuthService)));
  const admin = { username: 'sam', displayName: 'Sam Dlamini', role: 'admin' as const, twoStep: false, twoStepRequired: false };

  it('gives managers and admins their powers only once setup is finished', () => {
    auth.user.set(admin);
    expect(auth.canManage()).toBe(true);
    expect(auth.isAdmin()).toBe(true);
    auth.restrictions.set({ changePassword: true, setupTwoStep: false });   // still has the first password
    expect(auth.needsSetup()).toBe(true);
    expect(auth.canManage()).toBe(false);
    expect(auth.isAdmin()).toBe(false);
    auth.restrictions.set({ changePassword: false, setupTwoStep: true });   // must still set up two-step sign-in
    expect(auth.needsSetup()).toBe(true);
    expect(auth.isAdmin()).toBe(false);
    auth.restrictions.set({ changePassword: false, setupTwoStep: false });
    expect(auth.isAdmin()).toBe(true);
  });

  it('a viewer can never manage or administer', () => {
    auth.user.set({ ...admin, role: 'viewer' });
    expect(auth.canManage()).toBe(false);
    expect(auth.isAdmin()).toBe(false);
  });

  it('makes initials for the account button', () => {
    auth.user.set({ ...admin, displayName: 'Operations manager' });
    expect(auth.initials()).toBe('OM');
    auth.user.set({ ...admin, displayName: 'Administrator' });
    expect(auth.initials()).toBe('A');
  });

  it('signing out of the session on the server clears who is signed in', () => {
    auth.user.set(admin);
    auth.restrictions.set({ changePassword: true, setupTwoStep: false });
    (auth as any).api.onUnauthorized();   // what happens when the server says the sign-in has run out
    expect(auth.user()).toBeNull();
    expect(auth.needsSetup()).toBe(false);
  });
});

describe('browserName', () => {
  it('turns a browser string into something short a person can read', () => {
    expect(browserName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36')).toBe('Chrome on Windows');
    expect(browserName('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/120 Safari/537.36 Edg/120')).toBe('Edge on Windows');
    expect(browserName('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17 Safari/604')).toBe('Safari on iOS');
    expect(browserName('Mozilla/5.0 (X11; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0')).toBe('Firefox on Linux');
    expect(browserName('')).toBe('Unknown');
  });
});
