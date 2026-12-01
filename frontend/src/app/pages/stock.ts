import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';

import { Depot } from '../composants/depot';
import { Historique } from '../composants/historique';
import { Parametres } from '../composants/parametres';
import { Resultats } from '../composants/resultats';
import { SuiviCalcul } from '../composants/suivi-calcul';
import { Session } from '../core/session';
import { StockService } from '../core/stock';

@Component({
  selector: 'app-stock',
  imports: [Depot, SuiviCalcul, Resultats, Parametres, Historique],
  template: `
    @let utilisateur = session.utilisateur();
    <header class="entete">
      <div>
        <p class="sur-titre">GLOBALRETAIL · Plateforme d'aide à la décision</p>
        <h1>Module STOCK</h1>
      </div>
      @if (utilisateur) {
        <div class="compte">
          <span class="compte-nom">{{ utilisateur.nom }}</span>
          <span class="compte-role">{{ utilisateur.libelle_role }}</span>
          <button type="button" class="bouton-lien" (click)="deconnecter()">Se déconnecter</button>
        </div>
      }
    </header>

    <main class="contenu">
      @if (peutLancer) {
        <app-depot />
      } @else {
        <p class="carte note">Votre rôle permet de consulter les résultats. Le dépôt de données est réservé
          aux responsables Supply Chain et aux administrateurs.</p>
      }

      @if (stock.calcul(); as calcul) {
        <app-suivi-calcul [calcul]="calcul" [peutRelancer]="peutLancer" />
      }

      @if (stock.resultats().length) {
        <app-resultats />
      }

      <app-parametres [modifiable]="estAdmin" />
      <app-historique />
    </main>
  `,
})
export class Stock implements OnInit, OnDestroy {
  protected readonly session = inject(Session);
  protected readonly stock = inject(StockService);
  private readonly router = inject(Router);
  protected readonly peutLancer = this.session.aLeRole('admin', 'responsable_sc');
  protected readonly estAdmin = this.session.aLeRole('admin');

  ngOnInit(): void {
    this.stock.suivre().catch(() => undefined);
  }

  ngOnDestroy(): void {
    this.stock.arreter();
  }

  protected async deconnecter(): Promise<void> {
    await this.session.deconnecter();
    await this.router.navigate(['/connexion']);
  }
}
