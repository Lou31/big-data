import { Component, input } from '@angular/core';

/** Page provisoire pour les entrées du menu dont la vue n'est pas encore développée. */
@Component({
  selector: 'app-en-construction',
  template: `
    <h1 class="titre-page">{{ libelle() }}</h1>
    <section class="carte">
      <p class="note">Cette vue sera développée avec {{ us() }}.</p>
    </section>
  `,
})
export class EnConstruction {
  /** valeurs de `data` de la route, liées par withComponentInputBinding */
  readonly libelle = input.required<string>();
  readonly us = input.required<string>();
}
