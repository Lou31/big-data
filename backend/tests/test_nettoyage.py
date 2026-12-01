import json

import numpy as np
import pandas as pd
import pytest

from app.nettoyage import DonneesInvalides, convertir_date, convertir_quantite, lire_fichier, nettoyer_serie


def lignes_journalieres(valeurs, debut="2026-01-01", produit="P1", lieu="L1"):
    jour0 = pd.Timestamp(debut)
    return [
        {"id_produit": produit, "id_lieu": lieu, "date": (jour0 + pd.Timedelta(days=i)).strftime("%Y-%m-%d"), "q": v}
        for i, v in enumerate(valeurs)
    ]


def test_dates_aux_formats_mixtes():
    dates = convertir_date(pd.Series(["2026-01-05", "05/01/2026", "2026-13-45", None]))
    assert dates[0] == dates[1] == pd.Timestamp("2026-01-05")
    assert dates[2:].isna().all()


def test_quantites_en_texte():
    quantites = convertir_quantite(pd.Series(["1 250", 37, "12,5", None, "abc"]))
    assert quantites.tolist()[:3] == [1250.0, 37.0, 12.5]
    assert quantites[3:].isna().all()


def test_collection_requise_absente():
    with pytest.raises(DonneesInvalides, match="historique_stocks"):
        lire_fichier(json.dumps({"produits": [{"id_produit": "P1", "nom": "x"}],
                                 "lieux": [{"id_lieu": "L1", "nom": "y"}]}).encode())


def test_json_invalide():
    with pytest.raises(DonneesInvalides, match="JSON invalide"):
        lire_fichier(b"{ pas du json")


def test_doublon_negatif_et_reference_inconnue():
    lignes = lignes_journalieres([10, 12, -5, 14, 15])
    lignes.append(dict(lignes[0]))
    lignes.append({**lignes[1], "id_lieu": "L99"})
    lignes.append({**lignes[3], "id_produit": " p1 "})

    serie, compteur = nettoyer_serie(lignes, "q", {"P1"}, {"L1"}, imputation_max=3)

    assert compteur["doublon"] == 2
    assert compteur["référence inconnue"] == 1
    assert compteur["valeur négative"] == 1
    negatif = serie[serie["date"] == pd.Timestamp("2026-01-03")].iloc[0]
    assert negatif["valeur"] == pytest.approx(13.0)
    assert not negatif["est_fiable"]


def test_trou_court_comble_et_trou_long_conserve():
    valeurs = [10.0] * 3 + [None] * 2 + [20.0] * 3 + [None] * 6 + [30.0] * 3
    serie, compteur = nettoyer_serie(lignes_journalieres(valeurs), "q", {"P1"}, {"L1"}, imputation_max=3)

    assert compteur["valeur interpolée"] == 2
    assert compteur["non comblée"] == 6
    assert serie["valeur"].iloc[3] == pytest.approx(10 + 10 / 3)
    assert serie["valeur"].iloc[8:14].isna().all()
    assert not serie["est_fiable"].iloc[3:5].any()


def test_jour_absent_reconstitue():
    lignes = lignes_journalieres([10, 11, 12, 13, 14])
    del lignes[2]
    serie, compteur = nettoyer_serie(lignes, "q", {"P1"}, {"L1"}, imputation_max=3)

    assert len(serie) == 5
    assert compteur["jour manquant"] == 1
    assert serie["valeur"].iloc[2] == pytest.approx(12.0)


def test_valeur_aberrante_ecartee():
    rng = np.random.default_rng(0)
    valeurs = list(np.round(50 + rng.normal(0, 3, 60)))
    valeurs[30] = 750
    serie, compteur = nettoyer_serie(lignes_journalieres(valeurs), "q", {"P1"}, {"L1"}, imputation_max=3)

    assert compteur["valeur aberrante"] == 1
    assert serie["anomalie"].iloc[30] == "valeur aberrante"
    assert serie["valeur"].iloc[30] < 70


def test_pic_saisonnier_et_rupture_conserves():
    jours = np.arange(90)
    valeurs = list(np.round(20 * (1 + 2 * np.exp(-(((jours - 45) / 10) ** 2)))))
    valeurs[60:63] = [0, 0, 0]
    serie, compteur = nettoyer_serie(lignes_journalieres(valeurs), "q", {"P1"}, {"L1"}, imputation_max=3)

    assert compteur["valeur aberrante"] == 0
    assert serie["valeur"].max() == pytest.approx(60.0)
    assert (serie["valeur"].iloc[60:63] == 0).all()


def test_ventes_agregees_par_jour():
    lignes = [
        {"id_vente": "V1", "id_produit": "P1", "id_lieu": "L1", "date": "2026-01-01", "quantite": 3},
        {"id_vente": "V2", "id_produit": "P1", "id_lieu": "L1", "date": "2026-01-01", "quantite": 4},
        {"id_vente": "V2", "id_produit": "P1", "id_lieu": "L1", "date": "2026-01-01", "quantite": 4},
        {"id_vente": "V3", "id_produit": "P1", "id_lieu": "L1", "date": "2026-01-02", "quantite": 5},
    ]
    serie, compteur = nettoyer_serie(lignes, "quantite", {"P1"}, {"L1"}, imputation_max=3,
                                     agreger=True, cle_doublon=["id_vente"])
    assert compteur["doublon"] == 1
    assert serie["valeur"].tolist() == [7.0, 5.0]
