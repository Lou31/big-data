"""Enchaînement des étapes du module STOCK et suivi de leur avancement."""
import copy
import threading
import time
import uuid
from datetime import datetime, timezone

from loguru import logger
from pydantic import ValidationError
from sqlalchemy import desc, insert, select, update

from . import db, graphes
from .indicateur import calculer_indicateurs
from .nettoyage import DonneesInvalides, lire_fichier, nettoyer_referentiels, nettoyer_series
from .parametres import PARAMETRES_DEFAUT, Parametres

ETAPES = [
    ("depot", "Dépôt", "Lecture et validation du fichier JSON"),
    ("nettoyage", "Nettoyage", "Normalisation des formats et contrôle de fiabilité des données"),
    ("chargement", "Chargement", "Enregistrement des données propres dans PostgreSQL"),
    ("calcul", "Calcul", "Pente à t − 1 an, pente actuelle et indicateur de stock"),
    ("resultats", "Résultats", "Enregistrement des indicateurs en base"),
    ("graphes", "Graphes", "Mise en forme des graphes du dashboard"),
]
COLLECTIONS_ULTERIEURES = ("mouvements_stock", "ruptures_stock", "commandes_fournisseurs")
NOMS_SERIE = {"stock": "Stocks", "demande": "Ventes"}
LIBELLES_ANOMALIES = {
    "date illisible": "{n} lignes à la date illisible rejetées",
    "référence inconnue": "{n} lignes liées à un produit ou un lieu inconnu rejetées",
    "doublon": "{n} doublons supprimés",
    "valeur manquante": "{n} quantités manquantes",
    "valeur négative": "{n} quantités négatives écartées",
    "valeur aberrante": "{n} valeurs aberrantes écartées",
    "jour manquant": "{n} jours absents de l'historique",
    "valeur interpolée": "{n} valeurs reconstituées par interpolation",
    "non comblée": "{n} valeurs non reconstituées (trou trop long), ignorées par le calcul",
}
LIBELLES_TENDANCE = {"hausse": "en hausse", "baisse": "en baisse", "stable": "stables", "indetermine": "indéterminées"}


class Calcul:
    def __init__(self, nom_fichier: str, utilisateur: dict):
        self.id = uuid.uuid4().hex[:12]
        self.nom_fichier = nom_fichier
        self.id_utilisateur = utilisateur["id"]
        self.lance_par = utilisateur["nom"]
        self.debut = datetime.now(timezone.utc)
        self.duree_s = None
        self.statut = "en_cours"
        self.parametres = None
        self.etapes = [
            {"code": code, "nom": nom, "description": description, "statut": "en_attente",
             "duree_s": None, "resume": None, "messages": []}
            for code, nom, description in ETAPES
        ]

    def vers_dict(self) -> dict:
        return copy.deepcopy({
            "id": self.id, "nom_fichier": self.nom_fichier, "lance_par": self.lance_par, "debut": self.debut.isoformat(),
            "duree_s": self.duree_s, "statut": self.statut, "parametres": self.parametres, "etapes": self.etapes,
        })


_verrou = threading.Lock()
_calcul_courant: Calcul | None = None
cache_figures = {"id_calcul": None, "synthese": None, "details": {}}


def _info(texte):
    return {"niveau": "info", "texte": texte}


def _alerte(texte):
    return {"niveau": "avertissement", "texte": texte}


def demarrer(nom_fichier: str, utilisateur: dict) -> Calcul | None:
    global _calcul_courant
    with _verrou:
        if _calcul_courant and _calcul_courant.statut == "en_cours":
            return None
        _calcul_courant = Calcul(nom_fichier, utilisateur)
        return _calcul_courant


def dernier_calcul() -> dict | None:
    if _calcul_courant:
        return _calcul_courant.vers_dict()
    with db.engine.connect() as conn:
        rapport = conn.execute(
            select(db.calculs.c.rapport).order_by(desc(db.calculs.c.date_debut)).limit(1)
        ).scalar()
    return rapport


def id_dernier_calcul_reussi(conn) -> str | None:
    return conn.execute(
        select(db.calculs.c.id).where(db.calculs.c.statut == "termine")
        .order_by(desc(db.calculs.c.date_debut)).limit(1)
    ).scalar()


def parametres_du_calcul(conn, id_calcul: str) -> dict:
    rapport = conn.execute(select(db.calculs.c.rapport).where(db.calculs.c.id == id_calcul)).scalar()
    return (rapport or {}).get("parametres") or PARAMETRES_DEFAUT


# ---------- étapes ----------

def etape_depot(ctx, etape):
    data = lire_fichier(ctx["contenu"])
    ctx["data"] = data
    collections = {nom: len(v) for nom, v in data.items() if isinstance(v, list)}
    etape["messages"].append(_info(f"{sum(collections.values()):,} enregistrements lus dans "
                                   f"{len(collections)} collections".replace(",", " ")))
    ulterieures = [c for c in COLLECTIONS_ULTERIEURES if data.get(c)]
    if ulterieures:
        etape["messages"].append(_info(f"Conservées pour une version ultérieure : {', '.join(ulterieures)}"))

    with db.engine.begin() as conn:
        parametres = db.lire_parametres(conn)
        if parametres is None:
            parametres = PARAMETRES_DEFAUT
            objectifs = data.get("objectifs_prediction")
            if isinstance(objectifs, dict):
                try:
                    parametres = Parametres(**objectifs).model_dump()
                    etape["messages"].append(_info("Paramètres initialisés depuis objectifs_prediction"))
                except ValidationError:
                    etape["messages"].append(_alerte("objectifs_prediction invalides : paramètres par défaut utilisés"))
            db.ecrire_parametres(conn, parametres)
    ctx["parametres"] = parametres


def etape_nettoyage(ctx, etape):
    referentiels, messages = nettoyer_referentiels(ctx["data"])
    etape["messages"].extend(_alerte(m) for m in messages)
    resultats = nettoyer_series(ctx["data"], referentiels, ctx["parametres"]["imputation_max_jours"])

    total_points, points_douteux = 0, 0
    for serie, (df, compteur) in resultats.items():
        total_points += len(df)
        points_douteux += int((~df["est_fiable"]).sum())
        for anomalie, nombre in compteur.items():
            if nombre:
                etape["messages"].append(_alerte(f"{NOMS_SERIE[serie]} : {LIBELLES_ANOMALIES[anomalie].format(n=nombre)}"))

    taux = 100 * (1 - points_douteux / total_points)
    total_lisible = f"{total_points:,}".replace(",", " ")
    taux_lisible = f"{taux:.1f}".replace(".", ",")
    etape["messages"].insert(0, _info(f"{total_lisible} points journaliers produits, {taux_lisible} % fiables sans correction"))
    if points_douteux:
        etape["resume"] = f"{points_douteux} points corrigés ou écartés sur {total_lisible} (détail ci-dessous)"
    ctx["referentiels"] = referentiels
    ctx["series"] = {serie: df for serie, (df, _) in resultats.items()}


def etape_chargement(ctx, etape):
    series = {}
    for serie, df in ctx["series"].items():
        df = df.copy()
        df["date"] = df["date"].dt.date
        series[serie] = df
    with db.engine.begin() as conn:
        db.remplacer_donnees(conn, ctx["referentiels"], series)
    etape["messages"].append(_info(
        f"{len(series['stock'])} lignes de stock et {len(series['demande'])} lignes de ventes enregistrées, "
        f"{len(ctx['referentiels']['produits'])} produits, {len(ctx['referentiels']['lieux'])} lieux"
    ))


def etape_calcul(ctx, etape):
    parametres = ctx["parametres"]
    with db.engine.connect() as conn:
        donnees = db.lire_serie(conn, parametres["serie"])
    resultats = calculer_indicateurs(donnees, parametres)
    ctx["resultats"] = resultats

    repartition = resultats["tendance"].value_counts()
    detail = ", ".join(f"{n} {LIBELLES_TENDANCE[t]}" for t, n in repartition.items())
    etape["messages"].append(_info(
        f"Série « {parametres['serie']} », fenêtre de {parametres['fenetre_jours']} jours, "
        f"décalage de {parametres['decalage_jours']} jours"
    ))
    etape["messages"].append(_info(f"{len(resultats)} couples produit × lieu analysés : {detail}"))
    sans_indicateur = int(resultats["indicateur"].isna().sum())
    if sans_indicateur:
        etape["resume"] = f"{sans_indicateur} séries sans indicateur (données insuffisantes ou pente N-1 nulle)"
        etape["messages"].append(_alerte(etape["resume"]))


def etape_resultats(ctx, etape):
    resultats = ctx["resultats"].copy()
    resultats["date_reference"] = resultats["date_reference"].dt.date
    resultats["id_calcul"] = ctx["calcul"].id
    resultats["serie"] = ctx["parametres"]["serie"]
    with db.engine.begin() as conn:
        conn.execute(insert(db.resultats_indicateur), db.vers_lignes(resultats))
    etape["messages"].append(_info(f"{len(resultats)} indicateurs enregistrés dans resultats_indicateur"))


def etape_graphes(ctx, etape):
    id_calcul = ctx["calcul"].id
    with db.engine.connect() as conn:
        resultats = graphes.lire_resultats(conn, id_calcul)
        details = {
            (ligne["id_produit"], ligne["id_lieu"]): graphes.figure_detail(conn, ligne, ctx["parametres"])
            for ligne in resultats.to_dict("records")
        }
    cache_figures.update(id_calcul=id_calcul, synthese=graphes.figure_synthese(resultats), details=details)
    etape["messages"].append(_info(f"1 vue d'ensemble et {len(details)} graphes de détail générés"))


FONCTIONS = {
    "depot": etape_depot, "nettoyage": etape_nettoyage, "chargement": etape_chargement,
    "calcul": etape_calcul, "resultats": etape_resultats, "graphes": etape_graphes,
}


def executer(calcul: Calcul, contenu: bytes):
    logger.info("Calcul {} : démarrage ({})", calcul.id, calcul.nom_fichier)
    with db.engine.begin() as conn:
        conn.execute(insert(db.calculs).values(id=calcul.id, date_debut=calcul.debut, statut="en_cours",
                                               nom_fichier=calcul.nom_fichier, id_utilisateur=calcul.id_utilisateur))
    ctx = {"contenu": contenu, "calcul": calcul}
    debut = time.perf_counter()

    for etape in calcul.etapes:
        etape["statut"] = "en_cours"
        debut_etape = time.perf_counter()
        try:
            FONCTIONS[etape["code"]](ctx, etape)
            etape["statut"] = "termine"
            if etape["code"] == "depot":
                calcul.parametres = ctx["parametres"]
        except DonneesInvalides as exc:
            etape["statut"] = "echec"
            etape["resume"] = str(exc)
            etape["messages"].append({"niveau": "erreur", "texte": str(exc)})
        except Exception as exc:
            logger.exception("Calcul {} : échec de l'étape {}", calcul.id, etape["code"])
            etape["statut"] = "echec"
            etape["resume"] = "Erreur inattendue, voir les journaux du serveur"
            etape["messages"].append({"niveau": "erreur", "texte": f"{type(exc).__name__} : {exc}"})
        etape["duree_s"] = round(time.perf_counter() - debut_etape, 2)
        logger.info("Calcul {} : {} {} en {} s", calcul.id, etape["code"], etape["statut"], etape["duree_s"])
        if etape["statut"] == "echec":
            calcul.statut = "echec"
            break
    else:
        calcul.statut = "termine"

    calcul.duree_s = round(time.perf_counter() - debut, 2)
    with db.engine.begin() as conn:
        conn.execute(update(db.calculs).where(db.calculs.c.id == calcul.id)
                     .values(statut=calcul.statut, duree_s=calcul.duree_s, rapport=calcul.vers_dict()))
    logger.info("Calcul {} : {} en {} s", calcul.id, calcul.statut, calcul.duree_s)
