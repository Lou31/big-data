import { Component, inject } from '@angular/core';

import { formaterDate, formaterDuree } from '../core/format';
import { StatutCalcul } from '../core/modeles';
import { StockService } from '../core/stock';

@Component({
  selector: 'app-historique',
  template: `
    <details class="carte repli">
      <summary>Derniers calculs</summary>
      <ul class="historique">
        @for (c of stock.historique(); track c.id) {
          <li>
            <span>{{ date(c.date_debut) }}</span>
            <span [class]="'statut-' + c.statut">{{ statuts[c.statut] }}</span>
            <span>{{ c.nom_fichier }}</span>
            <span>{{ c.lance_par ?? '' }}</span>
            <span>{{ duree(c.duree_s) }}</span>
          </li>
        } @empty {
          <li>Aucun calcul pour le moment.</li>
        }
      </ul>
    </details>
  `,
})
export class Historique {
  protected readonly stock = inject(StockService);
  protected readonly date = formaterDate;
  protected readonly duree = formaterDuree;
  protected readonly statuts: Record<StatutCalcul, string> = { termine: 'Terminé', echec: 'Échec', en_cours: 'En cours' };
}
