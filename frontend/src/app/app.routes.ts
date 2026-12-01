import { Routes } from '@angular/router';

import { connecte, invite } from './core/gardes';

export const routes: Routes = [
  {
    path: 'connexion',
    title: 'Connexion · GLOBALRETAIL',
    canActivate: [invite],
    loadComponent: () => import('./pages/connexion').then((m) => m.Connexion),
  },
  {
    path: 'stock',
    title: 'Module STOCK · GLOBALRETAIL',
    canActivate: [connecte],
    loadComponent: () => import('./pages/stock').then((m) => m.Stock),
  },
  { path: '', pathMatch: 'full', redirectTo: 'stock' },
  { path: '**', redirectTo: 'stock' },
];
