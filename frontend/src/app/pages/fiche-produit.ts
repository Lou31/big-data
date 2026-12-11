import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';

import { Catalogue } from '../core/catalogue';
import { EntrepotSelectionne } from '../core/entrepot-selectionne';
import { formaterJour, formaterQuantite } from '../core/format';
import { messageErreur } from '../core/gardes';
import { Produit, StockEntrepot } from '../core/modeles';

@Component({
  selector: 'app-fiche-produit',
  imports: [RouterLink],
  template: `
    <p class="fil-ariane">
      <a class="lien" routerLink="/produits" [queryParams]="retourListe()">← Retour aux produits</a>
    </p>

    @switch (etat()) {
      @case ('chargement') {
        <p class="chargement" role="status"><span class="indicateur-chargement" aria-hidden="true"></span>Chargement de la fiche…</p>
      }
      @case ('introuvable') {
        <h1 class="titre-page">Produit introuvable</h1>
        <section class="carte"><p class="note">Ce produit n'existe pas ou ne fait plus partie du catalogue.</p></section>
      }
      @case ('erreur') {
        <p class="message-erreur" role="alert">{{ erreur() }}</p>
      }
      @default {
        @if (produit(); as p) {
          <div class="entete-produit">
            <p class="reference-produit">{{ p.reference }}</p>
            <h1 class="titre-page">{{ p.nom }}</h1>
          </div>

          <section class="carte" aria-labelledby="titre-infos-produit">
            <h2 id="titre-infos-produit" class="titre-carte">Informations produit</h2>
            <dl class="caracteristiques">
              <div><dt>Référence</dt><dd>{{ p.reference }}</dd></div>
              <div><dt>Nom</dt><dd>{{ p.nom }}</dd></div>
              <div><dt>Catégorie</dt><dd>{{ p.categorie ?? 'Non renseignée' }}</dd></div>
              @if (p.description) {
                <div class="large"><dt>Description</dt><dd>{{ p.description }}</dd></div>
              }
              @for (caracteristique of p.caracteristiques; track caracteristique.libelle) {
                <div><dt>{{ caracteristique.libelle }}</dt><dd>{{ caracteristique.valeur }}</dd></div>
              }
            </dl>
          </section>

          <section class="carte" aria-labelledby="titre-stock-entrepot">
            <h2 id="titre-stock-entrepot" class="titre-carte">Stock par entrepôt</h2>

            @if (!stocks().length) {
              <p class="alerte-perimetre" role="status">
                Aucun entrepôt ne vous est affecté : vous ne pouvez consulter aucun stock.
              </p>
            } @else {
              @if (sansHistorique()) {
                <p class="message-info-bloc" role="status">
                  Aucune observation de stock n'est disponible pour ce produit dans vos entrepôts.
                </p>
              }
              <div class="tableau-conteneur">
                <table class="tableau">
                  <caption class="visuellement-cache">Dernière quantité observée dans chacun de vos entrepôts</caption>
                  <thead>
                    <tr>
                      <th scope="col">Entrepôt</th>
                      <th scope="col">Localisation</th>
                      <th scope="col" class="nombre">Quantité observée</th>
                      <th scope="col">Date d'observation</th>
                      <th scope="col">État</th>
                      <th scope="col"><span class="visuellement-cache">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (stock of stocks(); track stock.entrepot.id) {
                      @let choisi = selection.id() === stock.entrepot.id;
                      @let inconnue = stock.quantite === null;
                      <tr [class.ligne-selectionnee]="choisi">
                        <td>
                          {{ stock.entrepot.nom }}
                          @if (choisi) {
                            <span class="badge-selection">Sélectionné</span>
                          }
                        </td>
                        <td>{{ stock.entrepot.ville ?? '—' }}</td>
                        <td class="nombre" [class.quantite-inconnue]="inconnue">{{ quantite(stock.quantite) }}</td>
                        <td>{{ jour(stock.date_observation) }}</td>
                        <td>
                          <span class="etat-observation" [class.absente]="inconnue">
                            {{ inconnue ? 'Aucune observation' : 'Observée' }}
                          </span>
                        </td>
                        <td class="action">
                          <a
                            class="lien"
                            [routerLink]="['/produits', p.id, 'historique']"
                            [queryParams]="{ entrepot: stock.entrepot.id }"
                            [attr.aria-label]="'Historique du stock à ' + stock.entrepot.nom"
                          >
                            Historique
                          </a>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        }
      }
    }
  `,
})
export class FicheProduit {
  /** paramètre :id de la route, lié par withComponentInputBinding */
  readonly id = input.required<string>();

  private readonly catalogue = inject(Catalogue);
  private readonly titre = inject(Title);
  protected readonly selection = inject(EntrepotSelectionne);
  protected readonly quantite = formaterQuantite;
  protected readonly jour = formaterJour;

  protected readonly etat = signal<'chargement' | 'pret' | 'introuvable' | 'erreur'>('chargement');
  protected readonly produit = signal<Produit | null>(null);
  protected readonly stocks = signal<StockEntrepot[]>([]);
  protected readonly erreur = signal('');

  protected readonly sansHistorique = computed(() => this.stocks().every((s) => s.quantite === null));
  protected readonly retourListe = computed(() => {
    const { q, page } = this.catalogue.derniereRecherche();
    return { q: q || null, page: page > 1 ? page : null };
  });

  constructor() {
    toObservable(this.id)
      .pipe(
        map(Number),
        tap(() => this.etat.set('chargement')),
        switchMap((id) =>
          forkJoin({ produit: this.catalogue.produit(id), stocks: this.catalogue.stocks(id) }).pipe(
            map((donnees) => ({ donnees, erreur: null })),
            catchError((erreur) => of({ donnees: null, erreur })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ donnees, erreur }) => {
        if (donnees) {
          this.produit.set(donnees.produit);
          this.stocks.set(donnees.stocks);
          this.titre.setTitle(`${donnees.produit.nom} · Global Retail`);
          this.etat.set('pret');
        } else if (erreur instanceof HttpErrorResponse && erreur.status === 404) {
          this.etat.set('introuvable');
        } else {
          this.erreur.set(messageErreur(erreur));
          this.etat.set('erreur');
        }
      });
  }
}
