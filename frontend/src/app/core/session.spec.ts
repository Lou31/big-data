import { versUtilisateur } from './session';

describe('versUtilisateur', () => {
  it('reprend la liste des rôles et des entrepôts envoyée par l’API', () => {
    const utilisateur = versUtilisateur({
      id: 1,
      email: 'a@b.fr',
      nom: 'A',
      roles: ['responsable_logistique', 'admin'],
      entrepots: [{ id: 'TLS', nom: 'Toulouse', ville: 'Toulouse' }],
    });
    expect(utilisateur.roles).toEqual(['responsable_logistique', 'admin']);
    expect(utilisateur.entrepots).toHaveLength(1);
  });

  it('accepte un rôle unique et ignore les rôles inconnus', () => {
    expect(versUtilisateur({ id: 1, email: 'a@b.fr', nom: 'A', role: 'admin' }).roles).toEqual(['admin']);
    expect(versUtilisateur({ id: 1, email: 'a@b.fr', nom: 'A', role: 'responsable_sc' }).roles).toEqual([]);
  });

  it('considère un utilisateur sans entrepôt transmis comme sans périmètre', () => {
    expect(versUtilisateur({ id: 1, email: 'a@b.fr', nom: 'A', roles: [] }).entrepots).toEqual([]);
  });
});
