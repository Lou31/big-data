export type Role = 'admin' | 'responsable_sc' | 'utilisateur_metier';

export interface Utilisateur {
  id: number;
  email: string;
  nom: string;
  role: Role;
  libelle_role: string;
}

export type StatutEtape = 'en_attente' | 'en_cours' | 'termine' | 'echec';
export type StatutCalcul = 'en_cours' | 'termine' | 'echec';

export interface MessageEtape {
  niveau: 'info' | 'avertissement' | 'erreur';
  texte: string;
}

export interface Etape {
  code: string;
  nom: string;
  description: string;
  statut: StatutEtape;
  duree_s: number | null;
  resume: string | null;
  messages: MessageEtape[];
}

export interface Parametres {
  serie: 'demande' | 'stock';
  fenetre_jours: number;
  decalage_jours: number;
  seuil_alerte: number;
  imputation_max_jours: number;
}

export interface Calcul {
  id: string;
  nom_fichier: string;
  lance_par: string | null;
  debut: string;
  duree_s: number | null;
  statut: StatutCalcul;
  parametres: Parametres | null;
  etapes: Etape[];
}

export interface ResumeCalcul {
  id: string;
  date_debut: string;
  duree_s: number | null;
  statut: StatutCalcul;
  nom_fichier: string | null;
  lance_par: string | null;
}

export type Tendance = 'hausse' | 'baisse' | 'stable' | 'indetermine';

export interface Resultat {
  id_produit: string;
  id_lieu: string;
  nom_produit: string;
  nom_lieu: string;
  categorie: string | null;
  pays: string | null;
  serie: 'demande' | 'stock';
  date_reference: string;
  pente_n1: number | null;
  pente_actuelle: number | null;
  indicateur: number | null;
  tendance: Tendance;
  taux_fiabilite: number;
}

export interface FigurePlotly {
  data: unknown[];
  layout: Record<string, unknown>;
}
