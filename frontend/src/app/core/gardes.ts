import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { Session } from './session';

export const connecte: CanActivateFn = async (_route, etat) => {
  const session = inject(Session);
  const router = inject(Router);
  return (await session.verifier()) || router.createUrlTree(['/connexion'], { queryParams: { retour: etat.url } });
};

export const invite: CanActivateFn = async () => {
  const session = inject(Session);
  const router = inject(Router);
  return (await session.verifier()) ? router.createUrlTree(['/stock']) : true;
};

/** Une session expirée en cours d'utilisation renvoie vers la connexion, en gardant la page d'origine. */
export const intercepteurSession: HttpInterceptorFn = (requete, suivant) => {
  const session = inject(Session);
  const router = inject(Router);
  return suivant(requete).pipe(
    catchError((erreur: HttpErrorResponse) => {
      if (erreur.status === 401 && !requete.url.startsWith('/api/auth/') && session.estConnecte()) {
        session.oublier();
        router.navigate(['/connexion'], { queryParams: { retour: router.url, expiree: 1 } });
      }
      return throwError(() => erreur);
    }),
  );
};

export function messageErreur(erreur: unknown): string {
  if (erreur instanceof HttpErrorResponse) {
    if (erreur.status === 0) {
      return "Serveur injoignable. Vérifiez que l'API est démarrée.";
    }
    const detail = erreur.error?.detail;
    if (typeof detail === 'string') {
      return detail;
    }
    if (Array.isArray(detail)) {
      return `Données invalides : ${detail.map((d: { msg: string }) => d.msg).join(', ')}`;
    }
    return `Erreur ${erreur.status}`;
  }
  return 'Erreur inattendue.';
}
