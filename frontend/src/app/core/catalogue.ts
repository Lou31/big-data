import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable } from 'rxjs';

import { Entrepot, PageResultats, Produit, ProduitResume, StockEntrepot } from './modeles';

export interface CriteresRecherche {
  q: string;
  page: number;
}

/** Accès aux entrepôts, produits et stocks. Le périmètre de l'utilisateur est appliqué par l'API. */
@Injectable({ providedIn: 'root' })
export class Catalogue {
  private readonly http = inject(HttpClient);

  /** dernière recherche, pour que la fiche produit ramène à la même liste */
  readonly derniereRecherche = signal<CriteresRecherche>({ q: '', page: 1 });

  entrepots(): Observable<Entrepot[]> {
    return this.http.get<Entrepot[]>('/api/entrepots');
  }

  rechercher({ q, page }: CriteresRecherche): Observable<PageResultats<ProduitResume>> {
    let params = new HttpParams().set('page', page);
    if (q) params = params.set('q', q);
    return this.http.get<PageResultats<ProduitResume>>('/api/produits', { params });
  }

  produit(id: number): Observable<Produit> {
    return this.http.get<Produit>(`/api/produits/${id}`);
  }

  stocks(idProduit: number): Observable<StockEntrepot[]> {
    return this.http.get<StockEntrepot[]>(`/api/produits/${idProduit}/stocks`);
  }
}
