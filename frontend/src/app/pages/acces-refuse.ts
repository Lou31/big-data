import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-acces-refuse',
  imports: [RouterLink],
  template: `
    <h1 class="titre-page">Accès non autorisé</h1>
    <section class="carte">
      <p class="note">Votre rôle ne permet pas d'accéder à cette page.</p>
      <p><a class="lien" routerLink="/tableau-de-bord">Revenir au tableau de bord</a></p>
    </section>
  `,
})
export class AccesRefuse {}
