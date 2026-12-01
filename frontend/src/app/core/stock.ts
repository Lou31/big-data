import { HttpClient, HttpParams } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { Calcul, FigurePlotly, Parametres, Resultat, ResumeCalcul, Tendance } from './modeles';

const INTERVALLE_SUIVI_MS = 400;
const PRIORITE_AFFICHAGE: Record<Tendance, number> = { hausse: 0, baisse: 1, stable: 2, indetermine: 3 };

/** État partagé du module STOCK : calcul suivi, résultats, graphes et historique. */
@Injectable({ providedIn: 'root' })
export class StockService {
  private readonly http = inject(HttpClient);
  private minuterie: ReturnType<typeof setTimeout> | undefined;
  private derniereDemandeDetail = 0;

  readonly calcul = signal<Calcul | null>(null);
  readonly dernierFichier = signal<File | null>(null);
  readonly resultats = signal<Resultat[]>([]);
  readonly historique = signal<ResumeCalcul[]>([]);
  readonly figureSynthese = signal<FigurePlotly | null>(null);
  readonly figureDetail = signal<FigurePlotly | null>(null);
  readonly selection = signal<Resultat | null>(null);
  readonly enCours = computed(() => this.calcul()?.statut === 'en_cours');

  async lancer(fichier: File): Promise<void> {
    const formulaire = new FormData();
    formulaire.append('fichier', fichier);
    await firstValueFrom(this.http.post('/api/calculs', formulaire));
    this.dernierFichier.set(fichier);
    await this.suivre();
  }

  /** Relit l'état du calcul jusqu'à la fin, puis recharge résultats et historique. */
  async suivre(): Promise<void> {
    clearTimeout(this.minuterie);
    const { calcul } = await firstValueFrom(this.http.get<{ calcul: Calcul | null }>('/api/calculs/dernier'));
    this.calcul.set(calcul);
    if (calcul?.statut === 'en_cours') {
      this.minuterie = setTimeout(() => this.suivre().catch(() => undefined), INTERVALLE_SUIVI_MS);
      return;
    }
    await Promise.all([this.chargerHistorique(), this.chargerResultats()]);
  }

  async chargerResultats(): Promise<void> {
    const { resultats } = await firstValueFrom(this.http.get<{ resultats: Resultat[] }>('/api/resultats'));
    this.resultats.set(resultats);
    if (!resultats.length) {
      this.figureSynthese.set(null);
      this.figureDetail.set(null);
      this.selection.set(null);
      return;
    }
    this.figureSynthese.set(await firstValueFrom(this.http.get<FigurePlotly>('/api/graphes/synthese')));
    const prioritaire = resultats.reduce((meilleur, r) =>
      PRIORITE_AFFICHAGE[r.tendance] < PRIORITE_AFFICHAGE[meilleur.tendance] ? r : meilleur,
    );
    await this.selectionner(prioritaire);
  }

  async selectionner(resultat: Resultat): Promise<void> {
    this.selection.set(resultat);
    const demande = ++this.derniereDemandeDetail;
    const params = new HttpParams().set('id_produit', resultat.id_produit).set('id_lieu', resultat.id_lieu);
    const figure = await firstValueFrom(this.http.get<FigurePlotly>('/api/graphes/detail', { params }));
    // un clic plus récent a pu partir entre-temps : on n'affiche que la dernière demande
    if (demande === this.derniereDemandeDetail) {
      this.figureDetail.set(figure);
    }
  }

  async chargerHistorique(): Promise<void> {
    this.historique.set(await firstValueFrom(this.http.get<ResumeCalcul[]>('/api/calculs')));
  }

  lireParametres(): Promise<Parametres> {
    return firstValueFrom(this.http.get<Parametres>('/api/parametres'));
  }

  enregistrerParametres(parametres: Parametres): Promise<Parametres> {
    return firstValueFrom(this.http.put<Parametres>('/api/parametres', parametres));
  }

  arreter(): void {
    clearTimeout(this.minuterie);
    this.calcul.set(null);
    this.dernierFichier.set(null);
    this.resultats.set([]);
    this.historique.set([]);
    this.figureSynthese.set(null);
    this.figureDetail.set(null);
    this.selection.set(null);
  }
}
