import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { Role, Utilisateur } from './modeles';

/** La session vit dans un cookie httpOnly posé par l'API : le front ne voit jamais le jeton. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly http = inject(HttpClient);
  private readonly courant = signal<Utilisateur | null>(null);
  private verificationEnCours: Promise<boolean> | null = null;

  readonly utilisateur = this.courant.asReadonly();
  readonly estConnecte = computed(() => this.courant() !== null);

  aLeRole(...roles: Role[]): boolean {
    const utilisateur = this.courant();
    return utilisateur !== null && roles.includes(utilisateur.role);
  }

  /** Demande à l'API si le cookie de session est encore valide (appelé par les gardes de route). */
  verifier(): Promise<boolean> {
    if (this.courant()) {
      return Promise.resolve(true);
    }
    this.verificationEnCours ??= firstValueFrom(this.http.get<Utilisateur>('/api/auth/moi'))
      .then(
        (utilisateur) => {
          this.courant.set(utilisateur);
          return true;
        },
        () => false,
      )
      .finally(() => (this.verificationEnCours = null));
    return this.verificationEnCours;
  }

  async connecter(email: string, motDePasse: string): Promise<void> {
    const utilisateur = await firstValueFrom(
      this.http.post<Utilisateur>('/api/auth/connexion', { email, mot_de_passe: motDePasse }),
    );
    this.courant.set(utilisateur);
  }

  async deconnecter(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/api/auth/deconnexion', {}));
    } finally {
      this.oublier();
    }
  }

  oublier(): void {
    this.courant.set(null);
  }
}
