import { Routes } from '@angular/router';
const loadComponent = () => import('./workspace').then((m) => m.Workspace);
export const routes: Routes = [
  { path: '', loadComponent },
  { path: 'assets', loadComponent },
  { path: 'assets/:id', loadComponent },
  { path: 'settings', loadComponent },
  { path: '**', redirectTo: '' },
];
