import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { Catalogue } from '../core/catalogue';
import { EntrepotSelectionne } from '../core/entrepot-selectionne';
import { messageErreur } from '../core/gardes';
import { Entrepot } from '../core/modeles';

@Component({
  selector: 'app-entrepots',
  imports: [RouterLink],
  template: `
    <div>
      <h1 class="titre-page">Entrepôts</h1>
      <p class="sous-titre-page">
        Les entrepôts qui vous sont attribués. L'entrepôt sélectionné est mis en avant dans les fiches produits.
      </p>
    </div>

    @switch (etat()) {
      @case ('chargement') {
        <p class="chargement" role="status"><span class="indicateur-chargement" aria-hidden="true"></span>Chargement des entrepôts…</p>
      }
      @case ('erreur') {
        <p class="message-erreur" role="alert">{{ erreur() }}</p>
      }
      @default {
        @if (entrepots().length) {
          <ul class="grille-entrepots" aria-label="Entrepôts attribués">
            @for (entrepot of entrepots(); track entrepot.id) {
              @let choisi = selection.id() === entrepot.id;
              <li class="carte carte-entrepot" [class.selectionne]="choisi">
                <h2 class="carte-entrepot-nom">{{ entrepot.nom }}</h2>
                <p class="carte-entrepot-ville">{{ entrepot.ville ?? 'Localisation non renseignée' }}</p>
                <p class="identifiant">Identifiant : {{ entrepot.id }}</p>
                <div class="actions-entrepot">
                  <button
                    type="button"
                    class="bouton bouton-secondaire"
                    [class.bouton-choisi]="choisi"
                    [attr.aria-pressed]="choisi"
                    (click)="selection.choisir(choisi ? null : entrepot.id)"
                  >
                    {{ choisi ? '✓ Sélectionné' : 'Sélectionner' }}
                  </button>
                  <a class="lien" routerLink="/produits">Consulter les produits</a>
                </div>
              </li>
            }
          </ul>
        } @else {
          <p class="alerte-perimetre" role="status">
            Aucun entrepôt ne vous est affecté : vous ne pouvez consulter aucun stock. Contactez un administrateur.
          </p>
        }
      }
    }
  `,
})
export class Entrepots {
  protected readonly selection = inject(EntrepotSelectionne);
  protected readonly etat = signal<'chargement' | 'pret' | 'erreur'>('chargement');
  protected readonly entrepots = signal<Entrepot[]>([]);
  protected readonly erreur = signal('');

  constructor() {
    inject(Catalogue)
      .entrepots()
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe({
        next: (entrepots) => {
          this.entrepots.set(entrepots);
          this.selection.verifier(entrepots.map((e) => e.id));
          this.etat.set('pret');
        },
        error: (erreur) => {
          this.erreur.set(messageErreur(erreur));
          this.etat.set('erreur');
        },
      });
  }
}
