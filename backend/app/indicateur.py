"""Indicateur de stock : comparaison de la pente actuelle avec la pente à la même période l'an dernier.

La « tangente » est estimée par la pente d'une régression linéaire sur une fenêtre glissante :
une dérivée point à point serait inutilisable sur des données journalières bruitées.
"""
import numpy as np
import pandas as pd
from scipy.stats import linregress

TAUX_COUVERTURE_MIN = 0.7
# en dessous de 0,2 % du niveau moyen par jour, la pente N-1 est jugée nulle et le ratio n'a plus de sens
SEUIL_PENTE_NULLE = 0.002


def regression(serie: pd.Series, fin: pd.Timestamp, fenetre: int):
    """Retourne (pente, ordonnée à l'origine, début de fenêtre), ou None si trop peu de points."""
    debut = fin - pd.Timedelta(days=fenetre - 1)
    points = serie.loc[debut:fin].dropna()
    if len(points) < max(3, int(np.ceil(fenetre * TAUX_COUVERTURE_MIN))):
        return None
    x = (points.index - debut).days.to_numpy(dtype=float)
    resultat = linregress(x, points.to_numpy(dtype=float))
    return float(resultat.slope), float(resultat.intercept), debut


def calculer_indicateur(pente_n1, pente_actuelle, niveau_reference):
    if pente_n1 is None or pente_actuelle is None:
        return None
    if abs(pente_n1) < SEUIL_PENTE_NULLE * max(abs(niveau_reference), 1.0):
        return None
    return (pente_actuelle - pente_n1) / abs(pente_n1)


def tendance(indicateur, seuil):
    if indicateur is None:
        return "indetermine"
    if indicateur > seuil:
        return "hausse"
    if indicateur < -seuil:
        return "baisse"
    return "stable"


def calculer_indicateurs(donnees: pd.DataFrame, parametres: dict) -> pd.DataFrame:
    """donnees : colonnes id_produit, id_lieu, date, valeur, est_fiable (une ligne par jour)."""
    fenetre = parametres["fenetre_jours"]
    decalage = pd.Timedelta(days=parametres["decalage_jours"])
    etendue = pd.Timedelta(days=fenetre - 1)
    lignes = []

    for (id_produit, id_lieu), groupe in donnees.groupby(["id_produit", "id_lieu"], sort=True):
        groupe = groupe.set_index("date").sort_index()
        serie = groupe["valeur"]
        date_reference = serie.last_valid_index()
        if date_reference is None:
            date_reference = groupe.index.max()

        date_n1 = date_reference - decalage
        actuelle = regression(serie, date_reference, fenetre)
        n1 = regression(serie, date_n1, fenetre)
        pente_actuelle = actuelle[0] if actuelle else None
        pente_n1 = n1[0] if n1 else None

        niveau_n1 = serie.loc[date_n1 - etendue:date_n1].mean()
        indicateur = calculer_indicateur(pente_n1, pente_actuelle, 0.0 if pd.isna(niveau_n1) else niveau_n1)

        fiabilite = pd.concat([
            groupe["est_fiable"].loc[date_reference - etendue:date_reference],
            groupe["est_fiable"].loc[date_n1 - etendue:date_n1],
        ])
        lignes.append({
            "id_produit": id_produit,
            "id_lieu": id_lieu,
            "date_reference": date_reference,
            "pente_n1": pente_n1,
            "pente_actuelle": pente_actuelle,
            "indicateur": indicateur,
            "tendance": tendance(indicateur, parametres["seuil_alerte"]),
            "taux_fiabilite": float(fiabilite.mean()) if len(fiabilite) else 0.0,
        })
    return pd.DataFrame(lignes)
