import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { messageErreur } from '../core/gardes';
import { Parametres as ParametresCalcul } from '../core/modeles';
import { StockService } from '../core/stock';

@Component({
  selector: 'app-parametres',
  imports: [ReactiveFormsModule],
  template: `
    <details class="carte repli">
      <summary>Paramètres du calcul</summary>
      <form class="grille-parametres" [formGroup]="formulaire" (ngSubmit)="enregistrer()">
        @if (!modifiable()) {
          <p class="note">Lecture seule : seul un administrateur peut modifier ces paramètres.</p>
        }
        <label>Série analysée
          <select formControlName="serie">
            <option value="demande">Demande (ventes)</option>
            <option value="stock">Stock</option>
          </select>
        </label>
        <label>Fenêtre de calcul de la pente (jours)
          <input type="number" formControlName="fenetre_jours" min="7" max="120" />
        </label>
        <label>Décalage de comparaison (jours)
          <input type="number" formControlName="decalage_jours" min="1" max="730" />
        </label>
        <label>Seuil d'alerte (%)
          <input type="number" formControlName="seuil_pourcent" min="1" max="500" />
        </label>
        <label>Trou maximal reconstitué (jours)
          <input type="number" formControlName="imputation_max_jours" min="0" max="30" />
        </label>
        @if (modifiable()) {
          <div class="actions">
            <span class="message-info" role="status" [class.erreur]="enErreur()">{{ message() }}</span>
            <button type="submit" class="bouton bouton-secondaire" [disabled]="formulaire.invalid || formulaire.pristine">
              Enregistrer
            </button>
          </div>
        }
      </form>
    </details>
  `,
})
export class Parametres implements OnInit {
  readonly modifiable = input(false);
  private readonly stock = inject(StockService);
  protected readonly message = signal('');
  protected readonly enErreur = signal(false);

  protected readonly formulaire = new FormGroup({
    serie: new FormControl<'demande' | 'stock'>('demande', { nonNullable: true }),
    fenetre_jours: new FormControl(28, { nonNullable: true, validators: [Validators.required, Validators.min(7), Validators.max(120)] }),
    decalage_jours: new FormControl(365, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(730)] }),
    seuil_pourcent: new FormControl(25, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(500)] }),
    imputation_max_jours: new FormControl(5, { nonNullable: true, validators: [Validators.required, Validators.min(0), Validators.max(30)] }),
  });

  async ngOnInit(): Promise<void> {
    if (!this.modifiable()) this.formulaire.disable();
    this.remplir(await this.stock.lireParametres());
  }

  protected async enregistrer(): Promise<void> {
    const { seuil_pourcent, ...valeurs } = this.formulaire.getRawValue();
    try {
      this.remplir(await this.stock.enregistrerParametres({ ...valeurs, seuil_alerte: seuil_pourcent / 100 }));
      this.enErreur.set(false);
      this.message.set("Paramètres enregistrés. Ils s'appliqueront au prochain calcul.");
    } catch (erreur) {
      this.enErreur.set(true);
      this.message.set(messageErreur(erreur));
    }
  }

  private remplir({ seuil_alerte, ...valeurs }: ParametresCalcul): void {
    this.formulaire.reset({ ...valeurs, seuil_pourcent: Math.round(seuil_alerte * 100) });
  }
}
