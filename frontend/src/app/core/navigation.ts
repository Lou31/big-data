import { Role, ROLES } from './modeles';

export const LIBELLES_ROLE: Record<Role, string> = {
  responsable_logistique: 'Responsable logistique',
  responsable_donnees: 'Responsable des données',
  admin: 'Administrateur',
};

export interface Page {
  chemin: string;
  libelle: string;
  description: string;
  roles: readonly Role[];
}

/** Source unique des droits d'accès du front : le menu et les gardes de route lisent tous deux ce tableau. */
export const PAGES = {
  tableauDeBord: {
    chemin: 'tableau-de-bord',
    libelle: 'Tableau de bord',
    description: 'Vue d’ensemble de votre espace.',
    roles: ROLES,
  },
  entrepots: {
    chemin: 'entrepots',
    libelle: 'Entrepôts',
    description: 'Consulter les entrepôts qui vous sont attribués.',
    roles: ['responsable_logistique'],
  },
  produits: {
    chemin: 'produits',
    libelle: 'Produits et stocks',
    description: 'Rechercher un produit, consulter son stock et son historique.',
    roles: ['responsable_logistique'],
  },
  imports: {
    chemin: 'imports',
    libelle: 'Suivi des imports',
    description: 'Consulter les bilans d’import, les anomalies et les rejets.',
    roles: ['responsable_donnees'],
  },
  parametres: {
    chemin: 'parametres',
    libelle: 'Paramètres de calcul',
    description: 'Régler la période d’analyse de la tendance.',
    roles: ['admin'],
  },
  tendances: {
    chemin: 'tendances',
    libelle: 'Analyse des tendances',
    description: 'Comparer la tendance de chaque stock à celle de l’an dernier.',
    roles: ['responsable_logistique', 'admin'],
  },
} as const satisfies Record<string, Page>;

const MENU: readonly Page[] = [
  PAGES.tableauDeBord,
  PAGES.entrepots,
  PAGES.produits,
  PAGES.imports,
  PAGES.parametres,
  PAGES.tendances,
];

export function estAutorise(rolesUtilisateur: readonly Role[], rolesPage: readonly Role[]): boolean {
  return rolesPage.some((role) => rolesUtilisateur.includes(role));
}

export function menuPour(roles: readonly Role[]): Page[] {
  return MENU.filter((page) => estAutorise(roles, page.roles));
}
