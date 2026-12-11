import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { delay, Observable, of, throwError } from 'rxjs';

import { PageResultats, ProduitResume, Utilisateur } from '../modeles';
import { PRODUITS, stockFictif, UTILISATEURS_FICTIFS } from './donnees';

/**
 * Bouchons de l'API, actifs avec `npm run start:bouchons` : ils permettent de développer les vues
 * avant que l'équipe back n'expose les endpoints. Aucune requête ne part vers le serveur dans ce mode.
 * Ils appliquent les mêmes règles de périmètre que l'API devra appliquer.
 */

const CLE_SESSION = 'bouchons.session';
const LATENCE_MS = 250;
const TAILLE_PAGE = 20;

type Gestionnaire = (requete: HttpRequest<unknown>, correspondance: RegExpMatchArray) => Observable<HttpEvent<unknown>>;

function ok(corps: unknown, statut = 200): Observable<HttpEvent<unknown>> {
  return of(new HttpResponse({ status: statut, body: corps }));
}

function erreur(requete: HttpRequest<unknown>, statut: number, detail: string): Observable<never> {
  return throwError(() => new HttpErrorResponse({ status: statut, error: { detail }, url: requete.url }));
}

function utilisateurConnecte(): Utilisateur | undefined {
  const id = Number(sessionStorage.getItem(CLE_SESSION));
  return UTILISATEURS_FICTIFS.find((u) => u.id === id);
}

/** Exige une session et le rôle de responsable logistique, comme le fera l'API. */
function avecLogistique(
  requete: HttpRequest<unknown>,
  suite: (utilisateur: Utilisateur) => Observable<HttpEvent<unknown>>,
): Observable<HttpEvent<unknown>> {
  const utilisateur = utilisateurConnecte();
  if (!utilisateur) return erreur(requete, 401, 'Session absente ou expirée.');
  if (!utilisateur.roles.includes('responsable_logistique')) {
    return erreur(requete, 403, 'Votre rôle ne permet pas cette action.');
  }
  return suite(utilisateur);
}

function sansAccents(texte: string): string {
  return texte.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const ROUTES: [methode: string, motif: RegExp, gestionnaire: Gestionnaire][] = [
  ['GET', /^\/api\/sante$/, () => ok({ api: 'ok', base: 'ok' })],

  [
    'POST',
    /^\/api\/auth\/connexion$/,
    (requete) => {
      const email = String((requete.body as { email?: string } | null)?.email ?? '').trim().toLowerCase();
      const utilisateur = UTILISATEURS_FICTIFS.find((u) => u.email === email);
      if (!utilisateur) return erreur(requete, 401, 'Email ou mot de passe incorrect.');
      sessionStorage.setItem(CLE_SESSION, String(utilisateur.id));
      return ok(utilisateur);
    },
  ],

  [
    'POST',
    /^\/api\/auth\/deconnexion$/,
    () => {
      sessionStorage.removeItem(CLE_SESSION);
      return ok(null, 204);
    },
  ],

  [
    'GET',
    /^\/api\/auth\/moi$/,
    (requete) => {
      const utilisateur = utilisateurConnecte();
      return utilisateur ? ok(utilisateur) : erreur(requete, 401, 'Session absente ou expirée.');
    },
  ],

  ['GET', /^\/api\/entrepots$/, (requete) => avecLogistique(requete, (utilisateur) => ok(utilisateur.entrepots))],

  [
    'GET',
    /^\/api\/produits$/,
    (requete) =>
      avecLogistique(requete, () => {
        const recherche = sansAccents(requete.params.get('q')?.trim() ?? '');
        const page = Math.max(1, Number(requete.params.get('page')) || 1);
        const trouves = PRODUITS.filter(
          (p) => !recherche || sansAccents(p.nom).includes(recherche) || sansAccents(p.reference).includes(recherche),
        );
        const elements: ProduitResume[] = trouves
          .slice((page - 1) * TAILLE_PAGE, page * TAILLE_PAGE)
          .map(({ id, reference, nom, categorie }) => ({ id, reference, nom, categorie }));
        const corps: PageResultats<ProduitResume> = { elements, total: trouves.length, page, taille: TAILLE_PAGE };
        return ok(corps);
      }),
  ],

  [
    'GET',
    /^\/api\/produits\/(\d+)$/,
    (requete, [, id]) =>
      avecLogistique(requete, () => {
        const produit = PRODUITS.find((p) => p.id === Number(id));
        return produit ? ok(produit) : erreur(requete, 404, 'Produit introuvable.');
      }),
  ],

  [
    'GET',
    /^\/api\/produits\/(\d+)\/stocks$/,
    (requete, [, id]) =>
      avecLogistique(requete, (utilisateur) => {
        if (!PRODUITS.some((p) => p.id === Number(id))) return erreur(requete, 404, 'Produit introuvable.');
        return ok(utilisateur.entrepots.map((entrepot) => stockFictif(Number(id), entrepot)));
      }),
  ],
];

function repondre(requete: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  for (const [methode, motif, gestionnaire] of ROUTES) {
    const correspondance = requete.method === methode ? requete.url.match(motif) : null;
    if (correspondance) return gestionnaire(requete, correspondance);
  }
  return erreur(requete, 501, `Pas encore simulé en mode bouchons : ${requete.method} ${requete.url}`);
}

export const intercepteurBouchons: HttpInterceptorFn = (requete) => repondre(requete).pipe(delay(LATENCE_MS));
