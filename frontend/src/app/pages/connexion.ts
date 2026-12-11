import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import { environment } from '../../environments/environment';
import { UTILISATEURS_FICTIFS } from '../core/bouchons/donnees';
import { messageErreur } from '../core/gardes';
import { Session } from '../core/session';

@Component({
  selector: 'app-connexion',
  imports: [ReactiveFormsModule],
  template: `
    <div class="page-connexion">
      <aside class="connexion-presentation">
        <p class="marque">GLOBALRETAIL</p>
        <p class="accroche">Plateforme d'aide à la décision</p>
        <ul>
          <li>Anticiper les ruptures et les surstocks</li>
          <li>Comparer chaque produit à la même période de l'an dernier</li>
          <li>Interroger les documents internes en langage naturel</li>
        </ul>
      </aside>

      <main class="connexion-formulaire">
        <h1>Connexion</h1>
        <p class="sous-titre">Accédez à votre espace avec votre adresse professionnelle.</p>

        @if (expiree()) {
          <p class="message-info-bloc" role="status">Votre session a expiré. Reconnectez-vous pour continuer.</p>
        }

        @if (bouchons) {
          <div class="aide-bouchons">
            <p>Mode bouchons : n'importe quel mot de passe est accepté avec l'un de ces comptes fictifs.</p>
            <ul>
              @for (compte of comptesFictifs; track compte.id) {
                <li>
                  <button type="button" class="bouton-lien" (click)="formulaire.controls.email.setValue(compte.email)">
                    {{ compte.email }}
                  </button>
                </li>
              }
            </ul>
          </div>
        }

        <form [formGroup]="formulaire" (ngSubmit)="connecter()" novalidate>
          <div class="champ">
            <label for="email">Adresse email</label>
            <input
              id="email"
              type="email"
              formControlName="email"
              autocomplete="username"
              [attr.aria-invalid]="invalide('email')"
              [attr.aria-describedby]="invalide('email') ? 'erreur-email' : null"
            />
            @if (invalide('email')) {
              <span class="erreur-champ" id="erreur-email">Saisissez une adresse email valide.</span>
            }
          </div>

          <div class="champ">
            <label for="mot-de-passe">Mot de passe</label>
            <div class="champ-mot-de-passe">
              <input
                id="mot-de-passe"
                [type]="afficher() ? 'text' : 'password'"
                formControlName="motDePasse"
                autocomplete="current-password"
                [attr.aria-invalid]="invalide('motDePasse')"
                [attr.aria-describedby]="invalide('motDePasse') ? 'erreur-mot-de-passe' : null"
              />
              <button
                type="button"
                class="bouton-afficher"
                [attr.aria-pressed]="afficher()"
                (click)="afficher.set(!afficher())"
              >
                {{ afficher() ? 'Masquer' : 'Afficher' }}
              </button>
            </div>
            @if (invalide('motDePasse')) {
              <span class="erreur-champ" id="erreur-mot-de-passe">Saisissez votre mot de passe.</span>
            }
          </div>

          @if (erreur(); as message) {
            <p class="message-erreur" role="alert">{{ message }}</p>
          }

          <button type="submit" class="bouton bouton-plein" [disabled]="envoi()">
            {{ envoi() ? 'Connexion…' : 'Se connecter' }}
          </button>
        </form>
      </main>
    </div>
  `,
})
export class Connexion {
  /** paramètres de l'URL, liés par withComponentInputBinding */
  readonly retour = input<string>();
  readonly expiree = input<string>();

  private readonly session = inject(Session);
  protected readonly bouchons = environment.bouchons;
  protected readonly comptesFictifs = UTILISATEURS_FICTIFS;
  private readonly router = inject(Router);
  protected readonly envoi = signal(false);
  protected readonly erreur = signal<string | null>(null);
  protected readonly afficher = signal(false);

  protected readonly formulaire = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    motDePasse: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected invalide(champ: 'email' | 'motDePasse'): boolean {
    const controle = this.formulaire.controls[champ];
    return controle.invalid && controle.touched;
  }

  protected async connecter(): Promise<void> {
    if (this.formulaire.invalid) {
      this.formulaire.markAllAsTouched();
      return;
    }
    const { email, motDePasse } = this.formulaire.getRawValue();
    this.envoi.set(true);
    this.erreur.set(null);
    try {
      await this.session.connecter(email, motDePasse);
      await this.router.navigateByUrl(this.cheminRetour());
    } catch (erreur) {
      this.erreur.set(erreur instanceof HttpErrorResponse && erreur.status === 401
        ? 'Email ou mot de passe incorrect.'
        : messageErreur(erreur));
      this.formulaire.controls.motDePasse.reset();
    } finally {
      this.envoi.set(false);
    }
  }

  /** N'accepte que les chemins internes, pour qu'un lien piégé ne puisse pas rediriger vers un autre site. */
  private cheminRetour(): string {
    const retour = this.retour();
    return retour && retour.startsWith('/') && !retour.startsWith('//') && !retour.startsWith('/connexion')
      ? retour
      : '/tableau-de-bord';
  }
}
