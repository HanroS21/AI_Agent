import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { routes } from './app.routes';
import { AuthService } from './core/auth.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withHashLocation(), withComponentInputBinding()),
    // Find out who is signed in. If somebody is, load their data before the first page is drawn.
    provideAppInitializer(async () => {
      const auth = inject(AuthService);
      await auth.check();
      if (auth.user()) await auth.loadAll();
    }),
  ],
};
