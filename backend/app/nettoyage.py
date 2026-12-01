"""Lecture, normalisation et contrôle de fiabilité des données du module STOCK."""
import json

import numpy as np
import pandas as pd


class DonneesInvalides(Exception):
    """Le fichier déposé ne peut pas être traité."""


CHAMPS_REQUIS = {
    "produits": ["id_produit", "nom"],
    "lieux": ["id_lieu", "nom"],
    "historique_stocks": ["id_produit", "id_lieu", "date", "quantite_stock"],
    "ventes": ["id_produit", "id_lieu", "date", "quantite"],
}
FORMATS_DATE = ("%Y-%m-%d", "%d/%m/%Y")
CLE_SERIE = ["id_produit", "id_lieu", "date"]

# une valeur est aberrante si elle s'écarte de plus de 6 écarts absolus médians ET dépasse 3 fois la médiane
# locale : les pics saisonniers réels (Noël, Black Friday) et les zéros de rupture sont conservés
FENETRE_ABERRANTS = 31
SEUIL_ABERRANTS = 6.0
RATIO_ABERRANT_MIN = 3.0

COMPTEURS = (
    "date illisible", "référence inconnue", "doublon", "valeur manquante", "valeur négative",
    "valeur aberrante", "jour manquant", "valeur interpolée", "non comblée",
)


def lire_fichier(contenu: bytes) -> dict:
    try:
        data = json.loads(contenu.decode("utf-8-sig"))
    except UnicodeDecodeError as exc:
        raise DonneesInvalides("Le fichier n'est pas encodé en UTF-8.") from exc
    except json.JSONDecodeError as exc:
        raise DonneesInvalides(f"JSON invalide (ligne {exc.lineno}, colonne {exc.colno}).") from exc
    if not isinstance(data, dict):
        raise DonneesInvalides("Le fichier doit contenir un objet JSON avec une clé par collection.")

    for collection, champs in CHAMPS_REQUIS.items():
        lignes = data.get(collection)
        if not isinstance(lignes, list) or not lignes:
            raise DonneesInvalides(f"La collection « {collection} » est absente ou vide.")
        if not all(isinstance(ligne, dict) for ligne in lignes):
            raise DonneesInvalides(f"La collection « {collection} » doit contenir des objets.")
        presents = set().union(*(ligne.keys() for ligne in lignes))
        manquants = [c for c in champs if c not in presents]
        if manquants:
            raise DonneesInvalides(f"Champs manquants dans « {collection} » : {', '.join(manquants)}.")
    return data


def normaliser_id(valeurs: pd.Series) -> pd.Series:
    return valeurs.astype("string").str.strip().str.upper()


def convertir_date(valeurs: pd.Series) -> pd.Series:
    texte = valeurs.astype("string").str.strip()
    dates = pd.to_datetime(texte, format=FORMATS_DATE[0], errors="coerce")
    for fmt in FORMATS_DATE[1:]:
        dates = dates.fillna(pd.to_datetime(texte, format=fmt, errors="coerce"))
    return dates


def convertir_quantite(valeurs: pd.Series) -> pd.Series:
    """Accepte 1250, "1250", "1 250" ou "12,5"."""
    texte = (
        valeurs.astype("string")
        .str.replace(r"[\s  ]", "", regex=True)
        .str.replace(",", ".", regex=False)
    )
    brut = pd.Series(texte.to_numpy(dtype=object, na_value=None), index=valeurs.index)
    return pd.to_numeric(brut, errors="coerce").astype(float)


def _referentiel(lignes, cle, colonnes, libelle, messages):
    df = pd.DataFrame(lignes).reindex(columns=colonnes)
    df[cle] = normaliser_id(df[cle]).fillna("")
    for colonne in colonnes[1:]:
        df[colonne] = df[colonne].astype("string").str.strip()

    ecartees = df[cle].eq("") | df.duplicated(cle)
    if ecartees.any():
        messages.append(f"{libelle} : {int(ecartees.sum())} lignes sans identifiant ou en double écartées")
    df = df[~ecartees].reset_index(drop=True)
    if "nom" in df:
        df["nom"] = df["nom"].fillna(df[cle])
    return df


def nettoyer_referentiels(data: dict) -> tuple[dict[str, pd.DataFrame], list[str]]:
    messages = []
    fournisseurs = _referentiel(data.get("fournisseurs") or [], "id_fournisseur",
                                ["id_fournisseur", "nom", "pays"], "Fournisseurs", messages)
    produits = _referentiel(data["produits"], "id_produit",
                            ["id_produit", "sku", "nom", "categorie", "id_fournisseur"], "Produits", messages)
    lieux = _referentiel(data["lieux"], "id_lieu", ["id_lieu", "nom", "type", "pays", "region"], "Lieux", messages)

    produits["sku"] = produits["sku"].str.upper()
    produits["id_fournisseur"] = normaliser_id(produits["id_fournisseur"])
    inconnus = produits["id_fournisseur"].notna() & ~produits["id_fournisseur"].isin(fournisseurs["id_fournisseur"])
    if inconnus.any():
        messages.append(f"Produits : {int(inconnus.sum())} fournisseurs inconnus retirés de la fiche produit")
        produits.loc[inconnus, "id_fournisseur"] = pd.NA

    return {"fournisseurs": fournisseurs, "produits": produits, "lieux": lieux}, messages


def _longueur_des_trous(manquant: pd.Series) -> pd.Series:
    groupe = (manquant != manquant.shift()).cumsum()
    return manquant.groupby(groupe).transform("size")


def _nettoyer_une_serie(groupe: pd.DataFrame, imputation_max: int) -> pd.DataFrame:
    serie = groupe.set_index("date").sort_index()
    serie = serie.reindex(pd.date_range(serie.index.min(), serie.index.max(), freq="D"))
    serie.loc[serie["id_produit"].isna(), "anomalie"] = "jour manquant"

    valeurs = serie["valeur"]
    mediane = valeurs.rolling(FENETRE_ABERRANTS, center=True, min_periods=7).median()
    ecart = (valeurs - mediane).abs()
    mad = ecart.rolling(FENETRE_ABERRANTS, center=True, min_periods=7).median()
    aberrant = (mad > 0) & (ecart > SEUIL_ABERRANTS * 1.4826 * mad) & (valeurs > RATIO_ABERRANT_MIN * mediane)
    serie.loc[aberrant, "anomalie"] = "valeur aberrante"
    serie.loc[aberrant, "valeur"] = np.nan

    manquant = serie["valeur"].isna()
    comblable = manquant & (_longueur_des_trous(manquant) <= imputation_max)
    interpolees = serie["valeur"].interpolate(method="time", limit_area="inside")
    serie["valeur"] = serie["valeur"].where(~comblable, interpolees)
    serie["interpolee"] = comblable & serie["valeur"].notna()

    serie["id_produit"] = groupe["id_produit"].iloc[0]
    serie["id_lieu"] = groupe["id_lieu"].iloc[0]
    return serie.rename_axis("date").reset_index()


def nettoyer_serie(lignes, colonne, ids_produits, ids_lieux, imputation_max,
                   agreger=False, cle_doublon=None) -> tuple[pd.DataFrame, dict]:
    """Retourne une série journalière par (produit, lieu), avec est_fiable et anomalie par jour."""
    compteur = dict.fromkeys(COMPTEURS, 0)
    df = pd.DataFrame(lignes)
    df["id_produit"] = normaliser_id(df["id_produit"])
    df["id_lieu"] = normaliser_id(df["id_lieu"])
    df["date"] = convertir_date(df["date"])
    df["valeur"] = convertir_quantite(df[colonne]) if colonne in df else np.nan

    illisible = df["date"].isna()
    compteur["date illisible"] = int(illisible.sum())
    df = df[~illisible]

    inconnue = ~df["id_produit"].isin(ids_produits) | ~df["id_lieu"].isin(ids_lieux)
    compteur["référence inconnue"] = int(inconnue.sum())
    df = df[~inconnue]

    cle = cle_doublon if cle_doublon and all(c in df for c in cle_doublon) else CLE_SERIE
    doublon = df.duplicated(cle, keep="last")
    compteur["doublon"] = int(doublon.sum())
    df = df[~doublon].copy()

    df["anomalie"] = pd.Series(None, index=df.index, dtype=object)
    df.loc[df["valeur"].isna(), "anomalie"] = "valeur manquante"
    negatif = df["valeur"] < 0
    df.loc[negatif, "anomalie"] = "valeur négative"
    df.loc[negatif, "valeur"] = np.nan

    if agreger:
        par_jour = df.groupby(CLE_SERIE)
        df = pd.concat([par_jour["valeur"].sum(min_count=1), par_jour["anomalie"].first()], axis=1).reset_index()

    propre = pd.concat(
        [_nettoyer_une_serie(g, imputation_max) for _, g in df.groupby(["id_produit", "id_lieu"])],
        ignore_index=True,
    )

    for anomalie, nombre in propre["anomalie"].value_counts().items():
        if anomalie in compteur:
            compteur[anomalie] = int(nombre)
    compteur["valeur interpolée"] = int(propre["interpolee"].sum())
    compteur["non comblée"] = int(propre["valeur"].isna().sum())

    propre["est_fiable"] = propre["anomalie"].isna()
    return propre[["id_produit", "id_lieu", "date", "valeur", "est_fiable", "anomalie"]], compteur


def nettoyer_series(data: dict, referentiels: dict, imputation_max: int) -> dict[str, tuple[pd.DataFrame, dict]]:
    ids_produits = set(referentiels["produits"]["id_produit"])
    ids_lieux = set(referentiels["lieux"]["id_lieu"])
    return {
        "stock": nettoyer_serie(data["historique_stocks"], "quantite_stock", ids_produits, ids_lieux, imputation_max),
        "demande": nettoyer_serie(data["ventes"], "quantite", ids_produits, ids_lieux, imputation_max,
                                  agreger=True, cle_doublon=["id_vente"]),
    }
