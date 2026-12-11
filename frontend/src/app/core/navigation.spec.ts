import { estAutorise, menuPour } from './navigation';

const chemins = (roles: Parameters<typeof menuPour>[0]) => menuPour(roles).map((page) => page.chemin);

describe('menuPour', () => {
  it('donne au responsable logistique les produits et ses entrepôts, sans les imports ni les paramètres', () => {
    expect(chemins(['responsable_logistique'])).toEqual(['tableau-de-bord', 'entrepots', 'produits', 'tendances']);
  });

  it('donne au responsable des données le suivi des imports', () => {
    expect(chemins(['responsable_donnees'])).toEqual(['tableau-de-bord', 'imports']);
  });

  it("donne à l'administrateur les paramètres de calcul", () => {
    expect(chemins(['admin'])).toEqual(['tableau-de-bord', 'parametres', 'tendances']);
  });

  it('cumule les entrées de plusieurs rôles sans doublon', () => {
    expect(chemins(['responsable_logistique', 'responsable_donnees'])).toEqual([
      'tableau-de-bord',
      'entrepots',
      'produits',
      'imports',
      'tendances',
    ]);
  });

  it("ne propose rien à un utilisateur sans rôle", () => {
    expect(chemins([])).toEqual([]);
  });
});

describe('estAutorise', () => {
  it('autorise dès qu’un rôle de l’utilisateur figure dans ceux de la page', () => {
    expect(estAutorise(['responsable_donnees', 'admin'], ['admin'])).toBe(true);
  });

  it('refuse quand aucun rôle ne correspond', () => {
    expect(estAutorise(['responsable_logistique'], ['responsable_donnees', 'admin'])).toBe(false);
  });
});
