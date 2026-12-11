import { formaterJour, formaterQuantite } from './format';

describe('formaterQuantite', () => {
  it('distingue une quantité nulle connue d’une quantité inconnue', () => {
    expect(formaterQuantite(0)).toBe('0 unité');
    expect(formaterQuantite(null)).toBe('Quantité inconnue');
  });

  it('accorde « unité » et sépare les milliers', () => {
    expect(formaterQuantite(1)).toBe('1 unité');
    expect(formaterQuantite(125)).toBe('125 unités');
    expect(formaterQuantite(12500).replace(/\s/g, ' ')).toBe('12 500 unités');
  });
});

describe('formaterJour', () => {
  it('affiche la date d’observation au format français, sans décalage de fuseau', () => {
    expect(formaterJour('2026-12-10')).toBe('10/12/2026');
    expect(formaterJour('2026-01-01T00:00:00Z')).toBe('01/01/2026');
  });

  it('affiche un tiret en l’absence de date', () => {
    expect(formaterJour(null)).toBe('—');
  });
});
