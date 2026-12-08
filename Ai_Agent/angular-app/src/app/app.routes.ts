import { Routes } from '@angular/router';

// One route for each page in the menu. The pages load when first opened.
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'overview' },
  { path: 'overview', loadComponent: () => import('./views/overview').then((m) => m.Overview) },
  { path: 'clients', loadComponent: () => import('./views/clients').then((m) => m.Clients) },
  { path: 'clients/:id', loadComponent: () => import('./views/client-detail').then((m) => m.ClientDetail) },
  { path: 'exodus', loadComponent: () => import('./views/exodus').then((m) => m.Exodus) },
  { path: 'people', loadComponent: () => import('./views/people').then((m) => m.People) },
  { path: 'systems', loadComponent: () => import('./views/systems').then((m) => m.Systems) },
  { path: 'settings', loadComponent: () => import('./views/settings').then((m) => m.Settings) },
  { path: 'account', loadComponent: () => import('./views/account').then((m) => m.Account) },
  { path: 'audit', loadComponent: () => import('./views/audit').then((m) => m.Audit) },
  { path: 'aheeva', loadComponent: () => import('./views/aheeva').then((m) => m.Aheeva) },
  { path: 'live', loadComponent: () => import('./views/live').then((m) => m.Live) },
  { path: 'perf', loadComponent: () => import('./views/perf').then((m) => m.Perf) },
  { path: 'wfm', loadComponent: () => import('./views/wfm').then((m) => m.Wfm) },
  { path: 'roster', loadComponent: () => import('./views/roster').then((m) => m.Roster) },
  { path: 'bulltech', loadComponent: () => import('./views/bulltech').then((m) => m.BullTech) },
  { path: 'btproducts', loadComponent: () => import('./views/bulltech').then((m) => m.BtProducts) },
  { path: '**', redirectTo: 'overview' },
];
