import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { environment } from '../../environments/environment';
import { Catalogue } from '../core/catalogue';
import { EntrepotSelectionne } from '../core/entrepot-selectionne';
import { LIBELLES_ROLE, menuPour } from '../core/navigation';
import { Session } from '../core/session';

/** Layout commun à toutes les pages connectées : barre du haut, menu selon les rôles, contenu. */
@Component({
  selector: 'app-coque',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a class="lien-evitement" href="#contenu" (click)="allerAuContenu($event)">Aller au contenu</a>

    <header class="barre-haut">
      <button
        type="button"
        class="bouton-menu"
        aria-controls="navigation"
        [attr.aria-expanded]="menuOuvert()"
        (click)="menuOuvert.set(!menuOuvert())"
      >
        Menu
      </button>
      <a class="marque-app" routerLink="/tableau-de-bord">Global Retail</a>

      @if (session.utilisateur(); as utilisateur) {
        <div class="compte">
          <span class="compte-identite">
            <span class="compte-nom">{{ utilisateur.nom }}</span>
            <span class="compte-email">{{ utilisateur.email }}</span>
          </span>
          @for (role of utilisateur.roles; track role) {
            <span class="compte-role">{{ libellesRole[role] }}</span>
          }
          <button type="button" class="bouton-lien" (click)="deconnecter()">Se déconnecter</button>
        </div>
      }
    </header>

    @if (bouchons) {
      <p class="bandeau-bouchons" role="note">Mode bouchons : données fictives, aucune requête n'est envoyée à l'API.</p>
    }

    <div class="cadre">
      <nav id="navigation" class="navigation" [class.ouverte]="menuOuvert()" aria-label="Navigation principale">
        <ul>
          @for (page of menu(); track page.chemin) {
            <li>
              <a
                [routerLink]="'/' + page.chemin"
                routerLinkActive="actif"
                ariaCurrentWhenActive="page"
                (click)="menuOuvert.set(false)"
              >
                {{ page.libelle }}
              </a>
            </li>
          }
        </ul>
      </nav>

      <main #contenu id="contenu" class="contenu" tabindex="-1">
        <router-outlet />
      </main>
    </div>
  `,
})
export class Coque {
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly entrepotSelectionne = inject(EntrepotSelectionne);
  private readonly catalogue = inject(Catalogue);
  private readonly contenu = viewChild.required<ElementRef<HTMLElement>>('contenu');

  protected readonly bouchons = environment.bouchons;
  protected readonly libellesRole = LIBELLES_ROLE;
  protected readonly menuOuvert = signal(false);
  protected readonly menu = computed(() => menuPour(this.session.utilisateur()?.roles ?? []));

  /** L'ancre #contenu ne fonctionne pas seule avec le routeur (base href) : on déplace le focus à la main. */
  protected allerAuContenu(evenement: Event): void {
    evenement.preventDefault();
    this.contenu().nativeElement.focus();
  }

  protected async deconnecter(): Promise<void> {
    await this.session.deconnecter();
    // le compte suivant ne doit pas hériter des choix de celui-ci
    this.entrepotSelectionne.choisir(null);
    this.catalogue.derniereRecherche.set({ q: '', page: 1 });
    await this.router.navigate(['/connexion']);
  }
}
