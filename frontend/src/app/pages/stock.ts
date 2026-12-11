import { Component, inject, OnDestroy, OnInit } from '@angular/core';

import { Depot } from '../composants/depot';
import { Historique } from '../composants/historique';
import { Parametres } from '../composants/parametres';
import { Resultats } from '../composants/resultats';
import { SuiviCalcul } from '../composants/suivi-calcul';
import { PAGES } from '../core/navigation';
import { Session } from '../core/session';
import { StockService } from '../core/stock';

@Component({
  selector: 'app-stock',
  imports: [Depot, SuiviCalcul, Resultats, Parametres, Historique],
  template: `
    <h1 class="titre-page">{{ titre }}</h1>

    @if (estAdmin) {
      <app-depot />
    } @else {
      <p class="carte note">Votre rôle permet de consulter les résultats. Le dépôt de données est réservé
        aux administrateurs.</p>
    }

    @if (stock.calcul(); as calcul) {
      <app-suivi-calcul [calcul]="calcul" [peutRelancer]="estAdmin" />
    }

    @if (stock.resultats().length) {
      <app-resultats />
    }

    <app-parametres [modifiable]="estAdmin" />
    <app-historique />
  `,
})
export class Stock implements OnInit, OnDestroy {
  protected readonly session = inject(Session);
  protected readonly stock = inject(StockService);
  protected readonly titre = PAGES.tendances.libelle;
  protected readonly estAdmin = this.session.aLeRole('admin');

  ngOnInit(): void {
    this.stock.suivre().catch(() => undefined);
  }

  ngOnDestroy(): void {
    this.stock.arreter();
  }
}
