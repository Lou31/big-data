"""Authentification : mots de passe Argon2, session JWT dans un cookie httpOnly, contrôle des rôles."""
import os
import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Cookie, Depends, HTTPException, status
from loguru import logger
from sqlalchemy import func, insert, select

from . import db

ROLES = {
    "admin": "Administrateur",
    "responsable_sc": "Responsable Supply Chain",
    "utilisateur_metier": "Utilisateur métier",
}
NOM_COOKIE = "session"
DUREE_SESSION = timedelta(hours=8)
ALGORITHME = "HS256"
LONGUEUR_MIN_MOT_DE_PASSE = 12
COOKIE_SECURISE = os.getenv("COOKIE_SECURE", "false").lower() == "true"

CLE_JWT = os.getenv("JWT_SECRET", "")
if len(CLE_JWT) < 32:
    logger.warning("JWT_SECRET absent ou trop court : clé aléatoire générée, les sessions seront perdues au redémarrage")
    CLE_JWT = secrets.token_urlsafe(48)

_hacheur = PasswordHasher()
# vérifié quand l'email est inconnu, pour que la réponse prenne le même temps que pour un vrai compte
_HASH_FACTICE = _hacheur.hash(secrets.token_urlsafe(16))


def hacher(mot_de_passe: str) -> str:
    return _hacheur.hash(mot_de_passe)


def verifier(hash_enregistre: str | None, mot_de_passe: str) -> bool:
    try:
        return _hacheur.verify(hash_enregistre or _HASH_FACTICE, mot_de_passe) and hash_enregistre is not None
    except (VerificationError, InvalidHashError):
        return False


def creer_jeton(id_utilisateur: int, maintenant: datetime | None = None) -> str:
    maintenant = maintenant or datetime.now(timezone.utc)
    charge = {"sub": str(id_utilisateur), "iat": maintenant, "exp": maintenant + DUREE_SESSION}
    return jwt.encode(charge, CLE_JWT, algorithm=ALGORITHME)


def lire_jeton(jeton: str) -> int | None:
    try:
        return int(jwt.decode(jeton, CLE_JWT, algorithms=[ALGORITHME])["sub"])
    except (jwt.InvalidTokenError, KeyError, ValueError):
        return None


class LimiteurTentatives:
    """Bloque un email après trop d'échecs de connexion sur une fenêtre glissante (protection force brute)."""

    def __init__(self, maximum: int = 5, fenetre_s: int = 900):
        self.maximum = maximum
        self.fenetre_s = fenetre_s
        self._echecs: dict[str, deque] = defaultdict(deque)
        self._verrou = threading.Lock()

    def _purger(self, cle: str, maintenant: float):
        echecs = self._echecs[cle]
        while echecs and maintenant - echecs[0] > self.fenetre_s:
            echecs.popleft()

    def est_bloque(self, cle: str, maintenant: float | None = None) -> bool:
        with self._verrou:
            self._purger(cle, maintenant or time.monotonic())
            return len(self._echecs[cle]) >= self.maximum

    def echec(self, cle: str, maintenant: float | None = None):
        with self._verrou:
            self._echecs[cle].append(maintenant or time.monotonic())

    def reussite(self, cle: str):
        with self._verrou:
            self._echecs.pop(cle, None)


limiteur = LimiteurTentatives()


def vers_public(ligne) -> dict:
    return {"id": ligne["id"], "email": ligne["email"], "nom": ligne["nom"],
            "role": ligne["role"], "libelle_role": ROLES[ligne["role"]]}


def trouver_par_email(conn, email: str):
    return conn.execute(
        select(db.utilisateurs).where(db.utilisateurs.c.email == email.strip().lower())
    ).mappings().first()


def creer_utilisateur(conn, email: str, nom: str, role: str, mot_de_passe: str) -> int:
    if role not in ROLES:
        raise ValueError(f"Rôle inconnu : {role}. Rôles possibles : {', '.join(ROLES)}")
    if "@" not in email or not nom.strip():
        raise ValueError("Un email valide et un nom non vide sont obligatoires")
    if len(mot_de_passe) < LONGUEUR_MIN_MOT_DE_PASSE:
        raise ValueError(f"Le mot de passe doit contenir au moins {LONGUEUR_MIN_MOT_DE_PASSE} caractères")
    return conn.execute(insert(db.utilisateurs).values(
        email=email.strip().lower(), nom=nom.strip(), role=role, mot_de_passe_hash=hacher(mot_de_passe),
        actif=True, date_creation=datetime.now(timezone.utc),
    ).returning(db.utilisateurs.c.id)).scalar_one()


def creer_admin_initial():
    """Crée le premier administrateur depuis ADMIN_EMAIL / ADMIN_PASSWORD si la base n'a aucun compte."""
    with db.engine.begin() as conn:
        if conn.execute(select(func.count()).select_from(db.utilisateurs)).scalar():
            return
        email, mot_de_passe = os.getenv("ADMIN_EMAIL"), os.getenv("ADMIN_PASSWORD")
        if not email or not mot_de_passe:
            logger.warning("Aucun compte en base : définissez ADMIN_EMAIL et ADMIN_PASSWORD "
                           "ou lancez python -m app.creer_utilisateur")
            return
        creer_utilisateur(conn, email, os.getenv("ADMIN_NOM", "Administrateur"), "admin", mot_de_passe)
        logger.info("Compte administrateur initial créé pour {}", email)


def utilisateur_courant(session: str | None = Cookie(default=None, alias=NOM_COOKIE)) -> dict:
    """Relit le compte en base à chaque requête : un compte désactivé ou un rôle modifié s'applique aussitôt."""
    id_utilisateur = lire_jeton(session) if session else None
    if id_utilisateur is not None:
        with db.engine.connect() as conn:
            ligne = conn.execute(
                select(db.utilisateurs).where(db.utilisateurs.c.id == id_utilisateur, db.utilisateurs.c.actif)
            ).mappings().first()
        if ligne:
            return vers_public(ligne)
    raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session absente ou expirée.")


def exiger_role(*roles: str):
    def verifier_role(utilisateur: dict = Depends(utilisateur_courant)) -> dict:
        if utilisateur["role"] not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Votre rôle ne permet pas cette action.")
        return utilisateur
    return verifier_role
