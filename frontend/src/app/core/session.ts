import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { Entrepot, Role, ROLES, Utilisateur } from './modeles';

/** Réponse de /api/auth/moi et /api/auth/connexion telle que l'API l'envoie. */
interface UtilisateurApi {
  id: number;
  email: string;
  nom: string;
  roles?: string[];
  /** l'API actuelle n'expose encore qu'un rôle unique */
  role?: string;
  entrepots?: Entrepot[];
}

export function versUtilisateur(api: UtilisateurApi): Utilisateur {
  const roles = (api.roles ?? (api.role ? [api.role] : [])).filter((r): r is Role =>
    (ROLES as readonly string[]).includes(r),
  );
  return { id: api.id, email: api.email, nom: api.nom, roles, entrepots: api.entrepots ?? [] };
}

/** La session vit dans un cookie httpOnly posé par l'API : le front ne voit jamais le jeton. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly http = inject(HttpClient);
  private readonly courant = signal<Utilisateur | null>(null);
  private verificationEnCours: Promise<boolean> | null = null;

  readonly utilisateur = this.courant.asReadonly();
  readonly estConnecte = computed(() => this.courant() !== null);

  aLeRole(...roles: Role[]): boolean {
    return this.courant()?.roles.some((role) => roles.includes(role)) ?? false;
  }

  /** Demande à l'API si le cookie de session est encore valide (appelé par les gardes de route). */
  verifier(): Promise<boolean> {
    if (this.courant()) {
      return Promise.resolve(true);
    }
    this.verificationEnCours ??= firstValueFrom(this.http.get<UtilisateurApi>('/api/auth/moi'))
      .then(
        (utilisateur) => {
          this.courant.set(versUtilisateur(utilisateur));
          return true;
        },
        () => false,
      )
      .finally(() => (this.verificationEnCours = null));
    return this.verificationEnCours;
  }

  async connecter(email: string, motDePasse: string): Promise<void> {
    const utilisateur = await firstValueFrom(
      this.http.post<UtilisateurApi>('/api/auth/connexion', { email, mot_de_passe: motDePasse }),
    );
    this.courant.set(versUtilisateur(utilisateur));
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
