import { Injectable, signal } from '@angular/core';

const CLE = 'entrepot.selectionne';

/** Entrepôt choisi sur la page « Entrepôts », repris par la fiche produit et l'historique. */
@Injectable({ providedIn: 'root' })
export class EntrepotSelectionne {
  private readonly courant = signal<string | null>(sessionStorage.getItem(CLE));
  readonly id = this.courant.asReadonly();

  choisir(id: string | null): void {
    if (id) sessionStorage.setItem(CLE, id);
    else sessionStorage.removeItem(CLE);
    this.courant.set(id);
  }

  /** Oublie un choix qui ne fait plus partie du périmètre (entrepôt retiré à l'utilisateur, autre compte). */
  verifier(autorises: readonly string[]): void {
    const id = this.courant();
    if (id && !autorises.includes(id)) this.choisir(null);
  }
}
