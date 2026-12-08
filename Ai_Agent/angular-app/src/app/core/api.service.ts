import { Injectable } from '@angular/core';

// Every call to the backend goes through here, so the sign-in cookie and the safety header are always sent.
@Injectable({ providedIn: 'root' })
export class ApiService {
  readonly base = location.port === '4200' ? 'http://localhost:3000' : '';
  /** Set by AuthService: called when the server says the sign-in has run out. */
  onUnauthorized: (() => void) | null = null;

  async request(path: string, init: RequestInit = {}): Promise<Response> {
    const res = await fetch(this.base + path, {
      cache: 'no-store',
      ...init,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'exahtech', ...(init.headers ?? {}) },
    });
    if (res.status === 401 && !path.startsWith('/api/auth/')) this.onUnauthorized?.();
    return res;
  }

  get(path: string) {
    return this.request(path);
  }

  put(path: string, body: unknown) {
    return this.request(path, { method: 'PUT', body: JSON.stringify(body) });
  }

  post(path: string, body: unknown = {}) {
    return this.request(path, { method: 'POST', body: JSON.stringify(body) });
  }
}
