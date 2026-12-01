import { Component, inject } from '@angular/core';

import { formaterNombre, formaterPourcent, LIBELLES_TENDANCE } from '../core/format';
import { Resultat } from '../core/modeles';
import { StockService } from '../core/stock';
import { GraphePlotly } from './graphe-plotly';

@Component({
  selector: 'app-resultats',
  imports: [GraphePlotly],
  template: `
    <section class="carte" aria-labelledby="titre-resultats">
      <h2 id="titre-resultats" class="titre-carte">Résultats</h2>
      <app-graphe-plotly
        [figure]="stock.figureSynthese()"
        libelle="Carte de chaleur de l'indicateur par produit et par lieu"
      />

      <div class="tableau-conteneur">
        <table class="tableau">
          <caption class="visuellement-cache">
            Indicateur de stock par produit et par lieu. Sélectionnez une ligne pour afficher son graphe.
          </caption>
          <thead>
            <tr>
              <th scope="col">Produit</th>
              <th scope="col">Lieu</th>
              <th scope="col" class="nombre">Pente N-1</th>
              <th scope="col" class="nombre">Pente actuelle</th>
              <th scope="col" class="nombre">Indicateur</th>
              <th scope="col">Tendance</th>
              <th scope="col" class="nombre">Fiabilité</th>
            </tr>
          </thead>
          <tbody>
            @for (r of stock.resultats(); track r.id_produit + r.id_lieu) {
              <tr
                tabindex="0"
                [attr.aria-selected]="estSelectionne(r)"
                (click)="stock.selectionner(r)"
                (keydown.enter)="stock.selectionner(r)"
                (keydown.space)="$event.preventDefault(); stock.selectionner(r)"
              >
                <td>{{ r.nom_produit }}</td>
                <td>{{ r.nom_lieu }}</td>
                <td class="nombre">{{ nombre(r.pente_n1) }}</td>
                <td class="nombre">{{ nombre(r.pente_actuelle) }}</td>
                <td class="nombre">{{ pourcent(r.indicateur) }}</td>
                <td><span class="badge" [class]="r.tendance">{{ tendances[r.tendance] }}</span></td>
                <td class="nombre">{{ pourcent(r.taux_fiabilite, false) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <app-graphe-plotly
        [figure]="stock.figureDetail()"
        [libelle]="'Évolution détaillée : ' + (stock.selection()?.nom_produit ?? '') + ', ' + (stock.selection()?.nom_lieu ?? '')"
      />
    </section>
  `,
})
export class Resultats {
  protected readonly stock = inject(StockService);
  protected readonly nombre = formaterNombre;
  protected readonly pourcent = formaterPourcent;
  protected readonly tendances = LIBELLES_TENDANCE;

  protected estSelectionne(resultat: Resultat): boolean {
    const selection = this.stock.selection();
    return selection?.id_produit === resultat.id_produit && selection?.id_lieu === resultat.id_lieu;
  }
}
