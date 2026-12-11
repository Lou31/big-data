import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';

import { roleAutorise } from './gardes';
import { Role } from './modeles';
import { Session } from './session';

function configurer(rolesUtilisateur: Role[]) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: Session,
        useValue: { verifier: async () => true, utilisateur: () => ({ roles: rolesUtilisateur }) },
      },
    ],
  });
}

function verifier(rolesPage?: readonly Role[]) {
  const route = { data: rolesPage ? { roles: rolesPage } : {} } as unknown as ActivatedRouteSnapshot;
  return TestBed.runInInjectionContext(() => roleAutorise(route, {} as RouterStateSnapshot));
}

describe('roleAutorise', () => {
  it('laisse passer un rôle autorisé', async () => {
    configurer(['admin']);
    expect(await verifier(['admin'])).toBe(true);
  });

  it('redirige vers la page « accès refusé » pour un rôle non autorisé', async () => {
    configurer(['responsable_logistique']);
    const resultat = await verifier(['responsable_donnees']);
    expect(resultat).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(resultat as UrlTree)).toBe('/acces-refuse');
  });

  it('laisse passer une route qui ne déclare aucun rôle', async () => {
    configurer([]);
    expect(await verifier()).toBe(true);
  });
});
