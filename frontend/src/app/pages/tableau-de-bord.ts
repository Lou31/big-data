import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { LIBELLES_ROLE, menuPour, PAGES } from '../core/navigation';
import { Session } from '../core/session';

@Component({
  selector: 'app-tableau-de-bord',
  imports: [RouterLink],
  template: `
    @if (session.utilisateur(); as utilisateur) {
      <div>
        <h1 class="titre-page">Bonjour {{ utilisateur.nom }}</h1>
        <p class="sous-titre-page">
          @if (utilisateur.roles.length) {
            {{ roles() }}
          } @else {
            Aucun rôle ne vous est attribué : contactez un administrateur.
          }
        </p>
      </div>

      @if (session.aLeRole('responsable_logistique')) {
        <section class="carte" aria-labelledby="titre-perimetre">
          <h2 id="titre-perimetre" class="titre-carte">Votre périmètre</h2>
          @if (utilisateur.entrepots.length) {
            <ul class="liste-entrepots">
              @for (entrepot of utilisateur.entrepots; track entrepot.id) {
                <li>
                  <strong>{{ entrepot.nom }}</strong>
                  @if (entrepot.ville) {
                    <span>{{ entrepot.ville }}</span>
                  }
                  <span class="identifiant">{{ entrepot.id }}</span>
                </li>
              }
            </ul>
          } @else {
            <p class="alerte-perimetre" role="status">
              Aucun entrepôt ne vous est affecté : vous ne pouvez consulter aucun stock. Contactez un administrateur.
            </p>
          }
        </section>
      }

      @if (acces().length) {
        <ul class="grille-acces" aria-label="Vos fonctionnalités">
          @for (page of acces(); track page.chemin) {
            <li>
              <a class="carte carte-acces" [routerLink]="'/' + page.chemin">
                <span class="carte-acces-titre">{{ page.libelle }}</span>
                <span class="carte-acces-texte">{{ page.description }}</span>
              </a>
            </li>
          }
        </ul>
      }
    }
  `,
})
export class TableauDeBord {
  protected readonly session = inject(Session);

  protected readonly roles = computed(() =>
    (this.session.utilisateur()?.roles ?? []).map((role) => LIBELLES_ROLE[role]).join(' · '),
  );
  protected readonly acces = computed(() =>
    menuPour(this.session.utilisateur()?.roles ?? []).filter((page) => page !== PAGES.tableauDeBord),
  );
}
