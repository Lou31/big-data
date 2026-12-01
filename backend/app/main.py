from contextlib import asynccontextmanager
from pathlib import Path

import pandas as pd
from fastapi import BackgroundTasks, Depends, FastAPI, File, HTTPException, Request, Response, UploadFile, status
from fastapi.responses import FileResponse
from loguru import logger
from pydantic import BaseModel, Field
from sqlalchemy import desc, select

from . import auth, db, graphes, pipeline
from .parametres import PARAMETRES_DEFAUT, Parametres

FICHIER_EXEMPLE = Path(__file__).resolve().parent.parent / "data" / "donnees_stock.json"
TAILLE_MAX = 20 * 1024 * 1024

connecte = Depends(auth.utilisateur_courant)
peut_lancer = Depends(auth.exiger_role("admin", "responsable_sc"))
administrateur = Depends(auth.exiger_role("admin"))


@asynccontextmanager
async def lifespan(_app):
    db.creer_tables()
    auth.creer_admin_initial()
    yield


app = FastAPI(title="GLOBALRETAIL · Module STOCK", lifespan=lifespan)


def _json(contenu: str) -> Response:
    return Response(content=contenu, media_type="application/json")


# ---------- authentification ----------

class Identifiants(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    mot_de_passe: str = Field(min_length=1, max_length=256)


@app.post("/api/auth/connexion", summary="Ouvrir une session")
def connexion(identifiants: Identifiants, request: Request, response: Response):
    email = identifiants.email.strip().lower()
    cle = f"{email}|{request.client.host if request.client else ''}"
    if auth.limiteur.est_bloque(cle):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                            "Trop de tentatives échouées. Réessayez dans quelques minutes.")

    with db.engine.connect() as conn:
        ligne = auth.trouver_par_email(conn, email)
    valide = auth.verifier(ligne["mot_de_passe_hash"] if ligne else None, identifiants.mot_de_passe)
    if not valide or not ligne["actif"]:
        auth.limiteur.echec(cle)
        logger.warning("Échec de connexion pour {}", email)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email ou mot de passe incorrect.")

    auth.limiteur.reussite(cle)
    response.set_cookie(
        auth.NOM_COOKIE, auth.creer_jeton(ligne["id"]),
        max_age=int(auth.DUREE_SESSION.total_seconds()), httponly=True, secure=auth.COOKIE_SECURISE,
        samesite="strict", path="/api",
    )
    logger.info("Connexion de {}", email)
    return auth.vers_public(ligne)


@app.post("/api/auth/deconnexion", status_code=204, summary="Fermer la session")
def deconnexion(response: Response):
    response.delete_cookie(auth.NOM_COOKIE, path="/api", httponly=True, secure=auth.COOKIE_SECURISE,
                           samesite="strict")


@app.get("/api/auth/moi", summary="Utilisateur connecté")
def moi(utilisateur: dict = connecte):
    return utilisateur


# ---------- calculs ----------

@app.get("/api/exemple", summary="Télécharger le jeu de données d'exemple", dependencies=[connecte])
def exemple():
    return FileResponse(FICHIER_EXEMPLE, media_type="application/json", filename="donnees_stock.json")


@app.post("/api/calculs", status_code=202, summary="Déposer un fichier et lancer un calcul")
async def lancer_calcul(taches: BackgroundTasks, fichier: UploadFile = File(...), utilisateur: dict = peut_lancer):
    contenu = await fichier.read(TAILLE_MAX + 1)
    if len(contenu) > TAILLE_MAX:
        raise HTTPException(413, "Fichier trop volumineux (20 Mo maximum).")
    calcul = pipeline.demarrer(fichier.filename or "fichier.json", utilisateur)
    if calcul is None:
        raise HTTPException(409, "Un calcul est déjà en cours.")
    taches.add_task(pipeline.executer, calcul, contenu)
    return {"id": calcul.id}


@app.get("/api/calculs/dernier", summary="État du calcul en cours ou du dernier calcul", dependencies=[connecte])
def dernier_calcul():
    return {"calcul": pipeline.dernier_calcul()}


@app.get("/api/calculs", summary="Historique des derniers calculs", dependencies=[connecte])
def historique_calculs():
    c, u = db.calculs.c, db.utilisateurs.c
    requete = (
        select(c.id, c.date_debut, c.duree_s, c.statut, c.nom_fichier, u.nom.label("lance_par"))
        .outerjoin(db.utilisateurs, u.id == c.id_utilisateur)
        .order_by(desc(c.date_debut)).limit(10)
    )
    with db.engine.connect() as conn:
        return [dict(ligne) for ligne in conn.execute(requete).mappings()]


# ---------- résultats et graphes ----------

@app.get("/api/resultats", summary="Indicateurs du dernier calcul réussi", dependencies=[connecte])
def resultats():
    with db.engine.connect() as conn:
        id_calcul = pipeline.id_dernier_calcul_reussi(conn)
        if id_calcul is None:
            return {"id_calcul": None, "resultats": []}
        df = graphes.lire_resultats(conn, id_calcul)
    df["date_reference"] = pd.to_datetime(df["date_reference"]).dt.strftime("%Y-%m-%d")
    return {"id_calcul": id_calcul, "resultats": db.vers_lignes(df)}


@app.get("/api/graphes/synthese", summary="Figure Plotly de la vue d'ensemble", dependencies=[connecte])
def graphe_synthese():
    with db.engine.connect() as conn:
        id_calcul = pipeline.id_dernier_calcul_reussi(conn)
        if id_calcul is None:
            raise HTTPException(404, "Aucun calcul réussi.")
        if pipeline.cache_figures["id_calcul"] == id_calcul:
            return _json(pipeline.cache_figures["synthese"])
        return _json(graphes.figure_synthese(graphes.lire_resultats(conn, id_calcul)))


@app.get("/api/graphes/detail", summary="Figure Plotly d'un couple produit × lieu", dependencies=[connecte])
def graphe_detail(id_produit: str, id_lieu: str):
    with db.engine.connect() as conn:
        id_calcul = pipeline.id_dernier_calcul_reussi(conn)
        if id_calcul is None:
            raise HTTPException(404, "Aucun calcul réussi.")
        cache = pipeline.cache_figures
        if cache["id_calcul"] == id_calcul and (id_produit, id_lieu) in cache["details"]:
            return _json(cache["details"][(id_produit, id_lieu)])
        resultats = graphes.lire_resultats(conn, id_calcul)
        ligne = resultats[(resultats["id_produit"] == id_produit) & (resultats["id_lieu"] == id_lieu)]
        if ligne.empty:
            raise HTTPException(404, "Couple produit × lieu inconnu.")
        parametres = pipeline.parametres_du_calcul(conn, id_calcul)
        return _json(graphes.figure_detail(conn, ligne.iloc[0].to_dict(), parametres))


# ---------- paramètres ----------

@app.get("/api/parametres", response_model=Parametres, summary="Paramètres du calcul", dependencies=[connecte])
def lire_parametres():
    with db.engine.connect() as conn:
        return db.lire_parametres(conn) or PARAMETRES_DEFAUT


@app.put("/api/parametres", response_model=Parametres, summary="Modifier les paramètres", dependencies=[administrateur])
def modifier_parametres(parametres: Parametres):
    with db.engine.begin() as conn:
        db.ecrire_parametres(conn, parametres.model_dump())
    return parametres
