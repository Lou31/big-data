import { StatutEtape, Tendance } from './modeles';

export const LIBELLES_TENDANCE: Record<Tendance, string> = {
  hausse: '↗ Hausse',
  baisse: '↘ Baisse',
  stable: '→ Stable',
  indetermine: '? Indéterminée',
};

export const LIBELLES_STATUT_ETAPE: Record<StatutEtape, string> = {
  termine: 'terminée',
  en_cours: 'en cours',
  echec: 'en échec',
  en_attente: 'en attente',
};

export function formaterDuree(secondes: number | null): string {
  if (secondes === null) return '';
  if (secondes < 1) return '< 1 s';
  const total = Math.round(secondes);
  return total < 60 ? `${total} s` : `${Math.floor(total / 60)} min ${total % 60} s`;
}

export function formaterDate(iso: string): string {
  return new Date(iso)
    .toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    .replace(',', '');
}

export function formaterNombre(valeur: number | null, decimales = 2): string {
  if (valeur === null) return 'n/d';
  const arrondi = Number(valeur.toFixed(decimales)) || 0;
  return arrondi.toLocaleString('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
}

export function formaterPourcent(valeur: number | null, signe = true): string {
  if (valeur === null) return 'n/d';
  const texte = Math.round(valeur * 100).toLocaleString('fr-FR');
  return `${signe && valeur > 0 ? '+' : ''}${texte} %`;
}

export function formaterTaille(octets: number): string {
  return `${(octets / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
}

/** Une absence d'observation (null) n'est jamais affichée comme un stock nul. */
export function formaterQuantite(quantite: number | null): string {
  if (quantite === null) return 'Quantité inconnue';
  return `${quantite.toLocaleString('fr-FR')} ${Math.abs(quantite) > 1 ? 'unités' : 'unité'}`;
}

/** « 2026-12-10 » → « 10/12/2026 », sans passer par Date pour ne pas décaler d'un jour selon le fuseau. */
export function formaterJour(jour: string | null): string {
  if (!jour) return '—';
  const [annee, mois, date] = jour.slice(0, 10).split('-');
  return `${date}/${mois}/${annee}`;
}
