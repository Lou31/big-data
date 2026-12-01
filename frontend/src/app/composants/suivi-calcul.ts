import { Component, computed, inject, input, signal } from '@angular/core';

import { formaterDate, formaterDuree, LIBELLES_STATUT_ETAPE } from '../core/format';
import { messageErreur } from '../core/gardes';
import { Calcul } from '../core/modeles';
import { StockService } from '../core/stock';

@Component({
  selector: 'app-suivi-calcul',
  template: `
    @let c = calcul();
    <section class="carte" aria-live="polite" aria-labelledby="titre-calcul">
      <div class="calcul-entete">
        <div class="calcul-titre" [class]="c.statut">
          <h2 id="titre-calcul">{{ titre() }}</h2>
          <p>
            Fichier : {{ c.nom_fichier }}
            @if (c.lance_par) { · Lancé par {{ c.lance_par }} }
            @if (c.duree_s !== null) { · Durée : {{ duree(c.duree_s) }} }
          </p>
          @if (alertes().length) {
            <ul class="alertes">
              @for (alerte of alertes(); track alerte.texte) {
                <li [class.echec]="alerte.echec">{{ alerte.texte }}</li>
              }
            </ul>
          }
        </div>
        @if (peutRelancer()) {
          <button
            type="button"
            class="bouton"
            [disabled]="stock.enCours() || !stock.dernierFichier()"
            [attr.title]="stock.dernierFichier() ? null : 'Déposez d\\'abord un fichier'"
            (click)="relancer()"
          >
            Calculer à nouveau
          </button>
        }
      </div>
      @if (erreur(); as message) {
        <p class="message-erreur" role="alert">{{ message }}</p>
      }

      <ol class="stepper" aria-label="Étapes du calcul">
        @for (etape of c.etapes; track etape.code) {
          <li [class]="etape.statut">
            <span class="pastille" aria-hidden="true">
              {{ etape.statut === 'termine' ? '✓' : etape.statut === 'echec' ? '✕' : '' }}
            </span>
            <span class="nom-etape">{{ etape.nom }}</span>
            <span class="visuellement-cache"> : {{ libelleStatut[etape.statut] }}</span>
          </li>
        }
      </ol>

      <div
        class="barre"
        [class.echec]="c.statut === 'echec'"
        role="progressbar"
        aria-label="Avancement du calcul"
        aria-valuemin="0"
        [attr.aria-valuemax]="c.etapes.length"
        [attr.aria-valuenow]="terminees()"
      >
        <div class="barre-remplie" [style.width.%]="(100 * terminees()) / c.etapes.length"></div>
      </div>
      <p class="compteur">{{ terminees() }} étapes sur {{ c.etapes.length }} terminées</p>

      <ul class="detail-etapes">
        @for (etape of c.etapes; track etape.code) {
          <li [class]="etape.statut">
            <div class="ligne-etape">
              <span class="nom-etape">{{ etape.nom }}</span>
              <span class="description">{{ etape.description }}</span>
              <span class="duree">
                @if (etape.statut === 'en_attente') {
                  {{ c.statut === 'echec' ? 'non exécutée' : '' }}
                } @else {
                  {{ duree(etape.duree_s) }}
                }
              </span>
            </div>
            @if (etape.messages.length) {
              <ul class="messages">
                @for (message of etape.messages; track $index) {
                  <li [class]="message.niveau">{{ message.texte }}</li>
                }
              </ul>
            }
          </li>
        }
      </ul>
    </section>
  `,
})
export class SuiviCalcul {
  readonly calcul = input.required<Calcul>();
  readonly peutRelancer = input(false);
  protected readonly stock = inject(StockService);
  protected readonly erreur = signal<string | null>(null);
  protected readonly duree = formaterDuree;
  protected readonly libelleStatut = LIBELLES_STATUT_ETAPE;

  protected readonly terminees = computed(() => this.calcul().etapes.filter((e) => e.statut === 'termine').length);
  protected readonly alertes = computed(() =>
    this.calcul()
      .etapes.filter((e) => e.resume)
      .map((e) => ({ texte: `${e.nom} : ${e.resume}`, echec: e.statut === 'echec' })),
  );
  protected readonly titre = computed(() => {
    const c = this.calcul();
    if (c.statut === 'en_cours') return 'Calcul en cours…';
    if (c.statut === 'termine') return `Calcul terminé le ${formaterDate(c.debut)}`;
    return `Le calcul du ${formaterDate(c.debut)} a échoué`;
  });

  protected async relancer(): Promise<void> {
    const fichier = this.stock.dernierFichier();
    if (!fichier) return;
    this.erreur.set(null);
    try {
      await this.stock.lancer(fichier);
    } catch (erreur) {
      this.erreur.set(messageErreur(erreur));
    }
  }
}
