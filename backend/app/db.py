import os

import pandas as pd
from sqlalchemy import (
    Boolean, CheckConstraint, Column, Date, DateTime, Float, ForeignKey, Integer, MetaData,
    PrimaryKeyConstraint, String, Table, Text, create_engine, delete, insert, select, text,
)
from sqlalchemy.dialects.postgresql import JSONB

from .parametres import PARAMETRES_DEFAUT

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+psycopg://stock:stock@localhost:5432/stock")
engine = create_engine(DATABASE_URL, pool_pre_ping=True)
metadata = MetaData()

utilisateurs = Table(
    "utilisateurs", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("email", String(255), nullable=False, unique=True),
    Column("nom", Text, nullable=False),
    Column("role", String(30), nullable=False),
    Column("mot_de_passe_hash", Text, nullable=False),
    Column("actif", Boolean, nullable=False),
    Column("date_creation", DateTime(timezone=True), nullable=False),
    CheckConstraint("role IN ('admin', 'responsable_sc', 'utilisateur_metier')", name="utilisateurs_role_valide"),
)

fournisseurs = Table(
    "fournisseurs", metadata,
    Column("id_fournisseur", String(20), primary_key=True),
    Column("nom", Text, nullable=False),
    Column("pays", Text),
)

produits = Table(
    "produits", metadata,
    Column("id_produit", String(20), primary_key=True),
    Column("sku", String(50)),
    Column("nom", Text, nullable=False),
    Column("categorie", Text),
    Column("id_fournisseur", String(20), ForeignKey("fournisseurs.id_fournisseur")),
)

lieux = Table(
    "lieux", metadata,
    Column("id_lieu", String(20), primary_key=True),
    Column("nom", Text, nullable=False),
    Column("type", Text),
    Column("pays", Text),
    Column("region", Text),
)


def _table_serie(nom, colonne_quantite):
    return Table(
        nom, metadata,
        Column("id_produit", String(20), ForeignKey("produits.id_produit"), nullable=False),
        Column("id_lieu", String(20), ForeignKey("lieux.id_lieu"), nullable=False),
        Column("date", Date, nullable=False),
        Column(colonne_quantite, Float),
        Column("est_fiable", Boolean, nullable=False),
        Column("anomalie", Text),
        PrimaryKeyConstraint("id_produit", "id_lieu", "date"),
    )


historique_stocks = _table_serie("historique_stocks", "quantite_stock")
ventes_journalieres = _table_serie("ventes_journalieres", "quantite")
TABLES_SERIE = {"stock": (historique_stocks, "quantite_stock"), "demande": (ventes_journalieres, "quantite")}

parametre = Table(
    "parametre", metadata,
    Column("id", Integer, primary_key=True),
    Column("serie", String(10), nullable=False),
    Column("fenetre_jours", Integer, nullable=False),
    Column("decalage_jours", Integer, nullable=False),
    Column("seuil_alerte", Float, nullable=False),
    Column("imputation_max_jours", Integer, nullable=False),
    CheckConstraint("id = 1", name="parametre_ligne_unique"),
)

calculs = Table(
    "calculs", metadata,
    Column("id", String(12), primary_key=True),
    Column("date_debut", DateTime(timezone=True), nullable=False),
    Column("duree_s", Float),
    Column("statut", String(10), nullable=False),
    Column("nom_fichier", Text),
    Column("id_utilisateur", Integer, ForeignKey("utilisateurs.id")),
    Column("rapport", JSONB),
)

resultats_indicateur = Table(
    "resultats_indicateur", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("id_calcul", String(12), ForeignKey("calculs.id"), nullable=False),
    Column("id_produit", String(20), ForeignKey("produits.id_produit"), nullable=False),
    Column("id_lieu", String(20), ForeignKey("lieux.id_lieu"), nullable=False),
    Column("serie", String(10), nullable=False),
    Column("date_reference", Date, nullable=False),
    Column("pente_n1", Float),
    Column("pente_actuelle", Float),
    Column("indicateur", Float),
    Column("tendance", String(20), nullable=False),
    Column("taux_fiabilite", Float, nullable=False),
)


def creer_tables():
    metadata.create_all(engine)


def vers_lignes(df: pd.DataFrame) -> list[dict]:
    """DataFrame vers dictionnaires Python, NaN et NA convertis en NULL."""
    return df.astype(object).where(df.notna(), None).to_dict("records")


def lire_parametres(conn) -> dict | None:
    ligne = conn.execute(select(parametre)).mappings().first()
    return {cle: ligne[cle] for cle in PARAMETRES_DEFAUT} if ligne else None


def ecrire_parametres(conn, valeurs: dict):
    conn.execute(delete(parametre))
    conn.execute(insert(parametre).values(id=1, **valeurs))


def remplacer_donnees(conn, referentiels: dict[str, pd.DataFrame], series: dict[str, pd.DataFrame]):
    """Le fichier déposé devient la nouvelle référence : les données et résultats précédents sont remplacés."""
    conn.execute(text(
        "TRUNCATE resultats_indicateur, historique_stocks, ventes_journalieres, produits, lieux, fournisseurs"
    ))
    a_inserer = [
        (fournisseurs, referentiels["fournisseurs"]),
        (produits, referentiels["produits"]),
        (lieux, referentiels["lieux"]),
        (historique_stocks, series["stock"].rename(columns={"valeur": "quantite_stock"})),
        (ventes_journalieres, series["demande"].rename(columns={"valeur": "quantite"})),
    ]
    for table, df in a_inserer:
        lignes = vers_lignes(df)
        if lignes:
            conn.execute(insert(table), lignes)


def lire_serie(conn, serie: str) -> pd.DataFrame:
    table, colonne = TABLES_SERIE[serie]
    requete = select(table.c.id_produit, table.c.id_lieu, table.c.date,
                     table.c[colonne].label("valeur"), table.c.est_fiable)
    return pd.read_sql(requete, conn, parse_dates=["date"])
