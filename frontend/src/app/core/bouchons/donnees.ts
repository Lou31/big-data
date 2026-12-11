import { Entrepot, Produit, StockEntrepot, Utilisateur } from '../modeles';

/** Données fictives du mode bouchons. Elles couvrent volontairement les cas limites des critères d'acceptation. */

export const ENTREPOTS = {
  TLS: { id: 'TLS', nom: 'Entrepôt Toulouse', ville: 'Toulouse' },
  BDX: { id: 'BDX', nom: 'Entrepôt Bordeaux', ville: 'Bordeaux' },
  LYS: { id: 'LYS', nom: 'Entrepôt Lyon', ville: 'Lyon' },
  // attribué à personne : sert à vérifier qu'aucun utilisateur n'en voit le stock
  PAR: { id: 'PAR', nom: 'Entrepôt Paris', ville: 'Paris' },
} satisfies Record<string, Entrepot>;

export const UTILISATEURS_FICTIFS: readonly Utilisateur[] = [
  {
    id: 1,
    email: 'logistique@globalretail.test',
    nom: 'Léa Martin',
    roles: ['responsable_logistique'],
    entrepots: [ENTREPOTS.TLS, ENTREPOTS.BDX, ENTREPOTS.LYS],
  },
  { id: 2, email: 'donnees@globalretail.test', nom: 'Hugo Bernard', roles: ['responsable_donnees'], entrepots: [] },
  { id: 3, email: 'admin@globalretail.test', nom: 'Inès Petit', roles: ['admin'], entrepots: [] },
  {
    id: 4,
    email: 'polyvalent@globalretail.test',
    nom: 'Noah Robert',
    roles: ['responsable_logistique', 'responsable_donnees'],
    entrepots: [ENTREPOTS.LYS],
  },
  { id: 5, email: 'sans-perimetre@globalretail.test', nom: 'Chloé Durand', roles: ['responsable_logistique'], entrepots: [] },
];

const FAMILLES: [code: string, nom: string, categorie: string | null][] = [
  ['ELEC-CASQ', 'Casque Bluetooth', 'Électronique'],
  ['ELEC-ENCE', 'Enceinte portable', 'Électronique'],
  ['ELEC-CHRG', 'Chargeur USB-C', 'Électronique'],
  ['MAIS-LAMP', 'Lampe de bureau LED', 'Maison'],
  ['MAIS-COUS', 'Coussin déhoussable', 'Maison'],
  ['MAIS-CAFE', 'Cafetière filtre', 'Maison'],
  ['MODE-VEST', 'Veste coupe-vent', 'Mode'],
  ['MODE-BASK', 'Baskets de running', 'Mode'],
  ['LOIS-JEU', 'Jeu de société familial', 'Loisirs'],
  ['DIV-ECHA', 'Échantillon fournisseur', null],
];
const VARIANTES = ['', ' Pro', ' Mini'];

/** 30 produits, dont des noms très proches (« Casque Bluetooth » / « Casque Bluetooth Pro ») distingués par la référence. */
export const PRODUITS: readonly Produit[] = FAMILLES.flatMap(([code, nom, categorie], f) =>
  VARIANTES.map((variante, v) => {
    const id = f * VARIANTES.length + v + 1;
    return {
      id,
      reference: `${code}-${String(v + 1).padStart(3, '0')}`,
      nom: `${nom}${variante}`,
      categorie,
      description: v === 2 ? null : `${nom}${variante} du catalogue Global Retail.`,
      caracteristiques:
        v === 2
          ? []
          : [
              { libelle: 'Poids', valeur: `${(0.2 + id * 0.15).toFixed(2).replace('.', ',')} kg` },
              { libelle: 'Couleur', valeur: ['Noir', 'Blanc', 'Bleu'][id % 3] },
            ],
    };
  }),
);

const PRODUIT_SANS_HISTORIQUE = PRODUITS.length;

/** Dernière observation fictive, déterministe pour un couple produit / entrepôt. */
export function stockFictif(idProduit: number, entrepot: Entrepot): StockEntrepot {
  // le premier produit reproduit l'exemple de l'épique : 125 unités, 0 unité, quantité inconnue
  if (idProduit === 1) {
    const exemple: Record<string, [number | null, string | null]> = {
      TLS: [125, '2026-12-10'],
      BDX: [0, '2026-12-09'],
      LYS: [null, null],
      PAR: [42, '2026-12-10'],
    };
    const [quantite, date] = exemple[entrepot.id];
    return { entrepot, quantite, date_observation: date };
  }
  if (idProduit === PRODUIT_SANS_HISTORIQUE) {
    return { entrepot, quantite: null, date_observation: null };
  }
  const graine = [...`${idProduit}${entrepot.id}`].reduce((total, c) => (total * 31 + c.charCodeAt(0)) % 9973, 7);
  if (graine % 7 === 0) return { entrepot, quantite: null, date_observation: null };
  const quantite = graine % 7 === 1 ? 0 : (graine % 400) + 1;
  return { entrepot, quantite, date_observation: `2026-12-${String(10 - (graine % 5)).padStart(2, '0')}` };
}
