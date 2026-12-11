import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';

import { Catalogue, CriteresRecherche } from '../core/catalogue';
import { messageErreur } from '../core/gardes';
import { PageResultats, ProduitResume } from '../core/modeles';

const DELAI_FRAPPE_MS = 300;

@Component({
  selector: 'app-produits',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <h1 class="titre-page">Produits</h1>

    <form class="recherche" role="search" (submit)="rechercherMaintenant($event)">
      <label for="recherche">Rechercher par référence ou par nom</label>
      <div class="recherche-ligne">
        <input
          id="recherche"
          type="search"
          [formControl]="champ"
          placeholder="Ex. ELEC-CASQ-001 ou casque"
          autocomplete="off"
          aria-describedby="compteur-produits"
        />
        <button type="submit" class="bouton bouton-secondaire">Rechercher</button>
      </div>
    </form>

    <section class="carte" aria-labelledby="titre-liste-produits" [attr.aria-busy]="etat() === 'chargement'">
      <h2 id="titre-liste-produits" class="visuellement-cache">Résultats de la recherche</h2>
      <p id="compteur-produits" class="compteur-resultats" role="status">
        @switch (etat()) {
          @case ('chargement') {
            <span class="indicateur-chargement" aria-hidden="true"></span>Recherche en cours…
          }
          @case ('pret') {
            {{ libelleTotal() }}
          }
        }
      </p>

      @if (etat() === 'erreur') {
        <p class="message-erreur" role="alert">{{ erreur() }}</p>
      }

      @if (resultats(); as page) {
        @if (page.total === 0 && etat() === 'pret') {
          <p class="vide">
            Aucun produit ne correspond à « {{ criteres().q }} ». Vérifiez l'orthographe ou saisissez une partie de la référence.
          </p>
        } @else if (page.elements.length) {
          <div class="tableau-conteneur" [class.en-attente]="etat() === 'chargement'">
            <table class="tableau">
              <caption class="visuellement-cache">Produits correspondant à la recherche</caption>
              <thead>
                <tr>
                  <th scope="col">Référence</th>
                  <th scope="col">Nom</th>
                  <th scope="col">Catégorie</th>
                  <th scope="col"><span class="visuellement-cache">Action</span></th>
                </tr>
              </thead>
              <tbody>
                @for (produit of page.elements; track produit.id) {
                  <tr>
                    <td class="reference">{{ produit.reference }}</td>
                    <td>{{ produit.nom }}</td>
                    <td>{{ produit.categorie ?? '—' }}</td>
                    <td class="action">
                      <a
                        class="lien"
                        [routerLink]="['/produits', produit.id]"
                        [attr.aria-label]="'Voir la fiche de ' + produit.nom + ' (' + produit.reference + ')'"
                      >
                        Voir la fiche
                      </a>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          @if (nbPages() > 1) {
            <nav class="pagination" aria-label="Pagination des produits">
              <button
                type="button"
                class="bouton bouton-secondaire"
                [disabled]="criteres().page <= 1"
                (click)="allerA(criteres().page - 1)"
              >
                Précédent
              </button>
              <span>Page {{ criteres().page }} sur {{ nbPages() }}</span>
              <button
                type="button"
                class="bouton bouton-secondaire"
                [disabled]="criteres().page >= nbPages()"
                (click)="allerA(criteres().page + 1)"
              >
                Suivant
              </button>
            </nav>
          }
        }
      }
    </section>
  `,
})
export class Produits {
  /** paramètres de l'URL (?q=…&page=…), liés par withComponentInputBinding */
  readonly q = input<string>();
  readonly page = input<string>();

  private readonly catalogue = inject(Catalogue);
  private readonly router = inject(Router);

  protected readonly champ = new FormControl('', { nonNullable: true });
  protected readonly etat = signal<'chargement' | 'pret' | 'erreur'>('chargement');
  protected readonly resultats = signal<PageResultats<ProduitResume> | null>(null);
  protected readonly erreur = signal('');

  protected readonly criteres = computed<CriteresRecherche>(() => ({
    q: (this.q() ?? '').trim(),
    page: Math.max(1, Math.floor(Number(this.page())) || 1),
  }));
  protected readonly nbPages = computed(() => {
    const page = this.resultats();
    return page ? Math.max(1, Math.ceil(page.total / page.taille)) : 1;
  });
  protected readonly libelleTotal = computed(() => {
    const total = this.resultats()?.total ?? 0;
    const nombre = `${total.toLocaleString('fr-FR')} produit${total > 1 ? 's' : ''}`;
    return this.criteres().q ? `${nombre} pour « ${this.criteres().q} »` : `${nombre} au catalogue`;
  });

  constructor() {
    // l'URL est la source de vérité : retour arrière, lien partagé et rechargement redonnent la même liste
    toObservable(this.criteres)
      .pipe(
        tap((criteres) => {
          this.etat.set('chargement');
          this.catalogue.derniereRecherche.set(criteres);
        }),
        switchMap((criteres) =>
          this.catalogue.rechercher(criteres).pipe(
            map((page) => ({ page, erreur: null })),
            catchError((erreur) => of({ page: null, erreur })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ page, erreur }) => {
        if (erreur) {
          this.erreur.set(messageErreur(erreur));
          this.etat.set('erreur');
          return;
        }
        this.resultats.set(page);
        this.etat.set('pret');
      });

    this.champ.valueChanges
      .pipe(
        debounceTime(DELAI_FRAPPE_MS),
        map((valeur) => valeur.trim()),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((q) => this.naviguer(q, 1, true));

    effect(() => {
      const q = this.criteres().q;
      if (this.champ.value.trim() !== q) this.champ.setValue(q, { emitEvent: false });
    });
  }

  protected rechercherMaintenant(evenement: Event): void {
    evenement.preventDefault();
    this.naviguer(this.champ.value.trim(), 1, true);
  }

  protected allerA(page: number): void {
    this.naviguer(this.criteres().q, page, false);
  }

  private naviguer(q: string, page: number, remplacer: boolean): void {
    this.router.navigate([], {
      queryParams: { q: q || null, page: page > 1 ? page : null },
      replaceUrl: remplacer,
    });
  }
}
