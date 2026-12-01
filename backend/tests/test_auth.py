from datetime import datetime, timedelta, timezone

import jwt
import pytest

from app import auth


def test_mot_de_passe_hache_et_verifie():
    hash_ = auth.hacher("correct horse battery")
    assert hash_.startswith("$argon2")
    assert auth.verifier(hash_, "correct horse battery")
    assert not auth.verifier(hash_, "mauvais mot de passe")


def test_compte_inconnu_refuse():
    assert not auth.verifier(None, "nimporte quoi")


def test_jeton_valide_puis_expire():
    assert auth.lire_jeton(auth.creer_jeton(42)) == 42
    il_y_a_9h = datetime.now(timezone.utc) - timedelta(hours=9)
    assert auth.lire_jeton(auth.creer_jeton(42, maintenant=il_y_a_9h)) is None


def test_jeton_falsifie_refuse():
    expiration = datetime.now(timezone.utc) + timedelta(hours=1)
    signe_ailleurs = jwt.encode({"sub": "1", "exp": expiration}, "une-autre-cle-de-plus-de-32-caracteres", "HS256")
    sans_signature = jwt.encode({"sub": "1", "exp": expiration}, None, "none")
    assert auth.lire_jeton(signe_ailleurs) is None
    assert auth.lire_jeton(sans_signature) is None
    assert auth.lire_jeton("pas.un.jeton") is None


def test_limiteur_bloque_apres_cinq_echecs_puis_libere():
    limiteur = auth.LimiteurTentatives(maximum=5, fenetre_s=900)
    for i in range(5):
        assert not limiteur.est_bloque("a@b.fr", maintenant=100 + i)
        limiteur.echec("a@b.fr", maintenant=100 + i)
    assert limiteur.est_bloque("a@b.fr", maintenant=110)
    assert not limiteur.est_bloque("autre@b.fr", maintenant=110)
    assert not limiteur.est_bloque("a@b.fr", maintenant=100 + 4 + 901)


@pytest.mark.parametrize("email, nom, role, mot_de_passe", [
    ("a@b.fr", "Nom", "inconnu", "un-mot-de-passe-long"),
    ("a@b.fr", "   ", "admin", "un-mot-de-passe-long"),
    ("pas-un-email", "Nom", "admin", "un-mot-de-passe-long"),
    ("a@b.fr", "Nom", "admin", "court"),
])
def test_creation_de_compte_refusee_avant_toute_ecriture(email, nom, role, mot_de_passe):
    with pytest.raises(ValueError):
        auth.creer_utilisateur(None, email, nom, role, mot_de_passe)


def test_reussite_efface_les_echecs():
    limiteur = auth.LimiteurTentatives(maximum=2, fenetre_s=900)
    limiteur.echec("a@b.fr", maintenant=1)
    limiteur.reussite("a@b.fr")
    limiteur.echec("a@b.fr", maintenant=2)
    assert not limiteur.est_bloque("a@b.fr", maintenant=3)
