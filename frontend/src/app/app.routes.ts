import { Route, Routes } from '@angular/router';

import { connecte, invite, roleAutorise } from './core/gardes';
import { Page, PAGES } from './core/navigation';

const TITRE = 'Global Retail';

function pageEnConstruction(page: Page, us: string, chemin = page.chemin, libelle = page.libelle): Route {
  return {
    path: chemin,
    title: `${libelle} · ${TITRE}`,
    canActivate: [roleAutorise],
    data: { roles: page.roles, libelle, us },
    loadComponent: () => import('./pages/en-construction').then((m) => m.EnConstruction),
  };
}

export const routes: Routes = [
  {
    path: 'connexion',
    title: `Connexion · ${TITRE}`,
    canActivate: [invite],
    loadComponent: () => import('./pages/connexion').then((m) => m.Connexion),
  },
  {
    path: '',
    canActivate: [connecte],
    loadComponent: () => import('./pages/coque').then((m) => m.Coque),
    children: [
      { path: '', pathMatch: 'full', redirectTo: PAGES.tableauDeBord.chemin },
      {
        path: PAGES.tableauDeBord.chemin,
        title: `${PAGES.tableauDeBord.libelle} · ${TITRE}`,
        loadComponent: () => import('./pages/tableau-de-bord').then((m) => m.TableauDeBord),
      },
      {
        path: PAGES.entrepots.chemin,
        title: `${PAGES.entrepots.libelle} · ${TITRE}`,
        canActivate: [roleAutorise],
        data: { roles: PAGES.entrepots.roles },
        loadComponent: () => import('./pages/entrepots').then((m) => m.Entrepots),
      },
      {
        path: PAGES.produits.chemin,
        title: `Produits · ${TITRE}`,
        canActivate: [roleAutorise],
        data: { roles: PAGES.produits.roles },
        loadComponent: () => import('./pages/produits').then((m) => m.Produits),
      },
      {
        path: `${PAGES.produits.chemin}/:id`,
        title: `Fiche produit · ${TITRE}`,
        canActivate: [roleAutorise],
        data: { roles: PAGES.produits.roles },
        loadComponent: () => import('./pages/fiche-produit').then((m) => m.FicheProduit),
      },
      pageEnConstruction(PAGES.produits, 'APP-04', `${PAGES.produits.chemin}/:id/historique`, 'Historique du stock'),
      pageEnConstruction(PAGES.imports, 'APP-05'),
      pageEnConstruction(PAGES.parametres, 'APP-06'),
      {
        path: PAGES.tendances.chemin,
        title: `${PAGES.tendances.libelle} · ${TITRE}`,
        canActivate: [roleAutorise],
        data: { roles: PAGES.tendances.roles },
        loadComponent: () => import('./pages/stock').then((m) => m.Stock),
      },
      {
        path: 'acces-refuse',
        title: `Accès non autorisé · ${TITRE}`,
        loadComponent: () => import('./pages/acces-refuse').then((m) => m.AccesRefuse),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
