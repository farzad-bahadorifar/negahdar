import { Routes } from '@angular/router';
import { landingEntryGuard } from './core/services/entry-routing';

const loadWorkspace = () => import('./workspace').then((m) => m.Workspace);
const loadLanding = () => import('./landing').then((m) => m.LandingPage);

export const routes: Routes = [
  { path: '', canActivate: [landingEntryGuard], loadComponent: loadLanding },
  { path: 'welcome', loadComponent: loadLanding },
  { path: 'app', pathMatch: 'full', redirectTo: 'app/home' },
  { path: 'app/home', loadComponent: loadWorkspace, data: { view: 'home' } },
  { path: 'app/assets', pathMatch: 'full', redirectTo: 'app/home' },
  { path: 'app/assets/:id', loadComponent: loadWorkspace, data: { view: 'asset' } },
  { path: 'app/settings', loadComponent: loadWorkspace, data: { view: 'settings' } },
  { path: 'assets', pathMatch: 'full', redirectTo: 'app/home' },
  { path: 'assets/:id', redirectTo: 'app/assets/:id' },
  { path: 'settings', pathMatch: 'full', redirectTo: 'app/settings' },
  { path: '**', redirectTo: '' },
];
