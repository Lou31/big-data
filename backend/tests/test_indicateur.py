import numpy as np
import pandas as pd
import pytest

from app.indicateur import calculer_indicateur, calculer_indicateurs, regression, tendance

PARAMETRES = {"fenetre_jours": 28, "decalage_jours": 365, "seuil_alerte": 0.25}


def test_pente_d_une_droite():
    jours = pd.date_range("2026-01-01", periods=40)
    serie = pd.Series(2.0 * np.arange(40) + 5, index=jours)
    pente, _, debut = regression(serie, jours[-1], 28)
    assert pente == pytest.approx(2.0)
    assert debut == jours[-28]


def test_fenetre_trop_lacunaire():
    jours = pd.date_range("2026-01-01", periods=28)
    serie = pd.Series(np.arange(28.0), index=jours)
    serie.iloc[::2] = np.nan
    assert regression(serie, jours[-1], 28) is None


def test_formule_de_l_indicateur():
    assert calculer_indicateur(2.0, 3.0, 50) == pytest.approx(0.5)
    assert calculer_indicateur(-2.0, -3.0, 50) == pytest.approx(-0.5)
    assert calculer_indicateur(None, 3.0, 50) is None


def test_pente_de_reference_quasi_nulle():
    assert calculer_indicateur(0.01, 1.0, 100) is None


def test_tendance():
    assert tendance(0.4, 0.25) == "hausse"
    assert tendance(-0.4, 0.25) == "baisse"
    assert tendance(0.1, 0.25) == "stable"
    assert tendance(None, 0.25) == "indetermine"


def test_pente_doublee_sur_un_an():
    jours = pd.date_range("2025-01-01", "2026-03-31")
    x = np.arange(len(jours), dtype=float)
    rupture = jours.get_loc(pd.Timestamp("2026-03-01"))
    # pente de 1 par jour en N-1, de 2 par jour sur la dernière fenêtre
    valeurs = np.where(x < rupture, 100 + x, 100 + rupture + 2 * (x - rupture))
    donnees = pd.DataFrame({"id_produit": "P1", "id_lieu": "L1", "date": jours,
                            "valeur": valeurs, "est_fiable": True})

    resultat = calculer_indicateurs(donnees, PARAMETRES).iloc[0]

    assert resultat["pente_n1"] == pytest.approx(1.0)
    assert resultat["pente_actuelle"] == pytest.approx(2.0)
    assert resultat["indicateur"] == pytest.approx(1.0)
    assert resultat["tendance"] == "hausse"
    assert resultat["taux_fiabilite"] == 1.0
