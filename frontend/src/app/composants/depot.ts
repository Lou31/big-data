import { Component, inject, signal } from '@angular/core';

import { formaterTaille } from '../core/format';
import { messageErreur } from '../core/gardes';
import { StockService } from '../core/stock';

@Component({
  selector: 'app-depot',
  template: `
    <section class="carte" aria-labelledby="titre-depot">
      <h2 id="titre-depot" class="titre-carte">Données d'entrée</h2>
      <form (submit)="lancer($event)">
        <label
          class="zone-depot"
          [class.survol]="survol()"
          for="fichier"
          (dragenter)="survoler($event)"
          (dragover)="survoler($event)"
          (dragleave)="survol.set(false)"
          (drop)="deposer($event)"
        >
          <input
            type="file"
            id="fichier"
            accept=".json,application/json"
            class="visuellement-cache"
            (change)="selectionner($event)"
          />
          <span class="zone-icone" aria-hidden="true">⇪</span>
          <span><strong>Déposez un fichier JSON</strong> ou cliquez pour le sélectionner</span>
          <span class="zone-fichier" [class.choisi]="fichier()">
            @if (fichier(); as f) {
              {{ f.name }} ({{ taille(f.size) }})
            } @else {
              Aucun fichier sélectionné
            }
          </span>
        </label>
        <div class="actions">
          <a class="lien" href="/api/exemple" download>Télécharger le jeu de données d'exemple</a>
          <button type="submit" class="bouton" [disabled]="!fichier() || envoi() || stock.enCours()">
            {{ envoi() ? 'Envoi…' : 'Lancer le calcul' }}
          </button>
        </div>
        @if (erreur(); as message) {
          <p class="message-erreur" role="alert">{{ message }}</p>
        }
      </form>
    </section>
  `,
})
export class Depot {
  protected readonly stock = inject(StockService);
  protected readonly fichier = signal<File | null>(null);
  protected readonly survol = signal(false);
  protected readonly envoi = signal(false);
  protected readonly erreur = signal<string | null>(null);
  protected readonly taille = formaterTaille;

  protected selectionner(evenement: Event): void {
    this.choisir((evenement.target as HTMLInputElement).files?.[0] ?? null);
  }

  protected survoler(evenement: DragEvent): void {
    evenement.preventDefault();
    this.survol.set(true);
  }

  protected deposer(evenement: DragEvent): void {
    evenement.preventDefault();
    this.survol.set(false);
    const fichier = evenement.dataTransfer?.files[0];
    if (fichier) this.choisir(fichier);
  }

  protected async lancer(evenement: Event): Promise<void> {
    evenement.preventDefault();
    const fichier = this.fichier();
    if (!fichier) return;
    this.erreur.set(null);
    this.envoi.set(true);
    try {
      await this.stock.lancer(fichier);
    } catch (erreur) {
      this.erreur.set(messageErreur(erreur));
    } finally {
      this.envoi.set(false);
    }
  }

  private choisir(fichier: File | null): void {
    this.fichier.set(fichier);
    this.erreur.set(null);
  }
}
