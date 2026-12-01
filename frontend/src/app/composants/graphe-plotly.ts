import { Component, DestroyRef, ElementRef, effect, inject, input, viewChild } from '@angular/core';

import { FigurePlotly } from '../core/modeles';

type ModulePlotly = typeof import('plotly.js-dist-min').default;

const CONFIG = { responsive: true, displaylogo: false, modeBarButtonsToRemove: ['lasso2d', 'select2d'] };

/** Les figures sont construites en Python (Plotly) ; ce composant se contente de les dessiner. */
@Component({
  selector: 'app-graphe-plotly',
  template: `<div #zone class="graphe" role="figure" [attr.aria-label]="libelle()"></div>`,
})
export class GraphePlotly {
  readonly figure = input.required<FigurePlotly | null>();
  readonly libelle = input('');
  private readonly zone = viewChild.required<ElementRef<HTMLDivElement>>('zone');
  private plotly: ModulePlotly | undefined;

  constructor() {
    effect(async () => {
      const figure = this.figure();
      const element = this.zone().nativeElement;
      if (!figure) return;
      // chargé à la demande : Plotly pèse plusieurs Mo et n'est pas utile à la page de connexion
      if (!this.plotly) {
        const module = await import('plotly.js-dist-min');
        this.plotly = (module.default ?? module) as ModulePlotly;
      }
      await this.plotly.react(element, figure.data, figure.layout, CONFIG);
    });
    inject(DestroyRef).onDestroy(() => this.plotly?.purge(this.zone().nativeElement));
  }
}
