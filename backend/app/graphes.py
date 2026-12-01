import pandas as pd
import plotly.graph_objects as go
from sqlalchemy import select

from . import db
from .indicateur import regression

BLEU = "#2c4a66"
GRIS = "#9aa7b3"
VERT = "#4f9a68"
ORANGE = "#c7943e"
POLICE = dict(family="Poppins, Segoe UI, sans-serif", color="#3a4a5a", size=12)


def _mise_en_page(figure: go.Figure, titre: str, hauteur: int):
    figure.update_layout(
        title=dict(text=titre, x=0, font=dict(size=15, color=BLEU)),
        template="simple_white",
        font=POLICE,
        height=hauteur,
        margin=dict(l=60, r=20, t=60, b=40),
        separators=", ",
        legend=dict(orientation="h", yanchor="top", y=-0.12, x=0),
    )


def lire_resultats(conn, id_calcul: str) -> pd.DataFrame:
    r, p, l = db.resultats_indicateur, db.produits, db.lieux
    requete = (
        select(r, p.c.nom.label("nom_produit"), p.c.categorie, l.c.nom.label("nom_lieu"), l.c.pays)
        .join(p, p.c.id_produit == r.c.id_produit)
        .join(l, l.c.id_lieu == r.c.id_lieu)
        .where(r.c.id_calcul == id_calcul)
        .order_by(r.c.id_produit, r.c.id_lieu)
    )
    return pd.read_sql(requete, conn)


def figure_synthese(resultats: pd.DataFrame) -> str:
    tableau = resultats.pivot(index="nom_produit", columns="nom_lieu", values="indicateur") * 100
    textes = tableau.map(lambda v: "n/d" if pd.isna(v) else f"{v:+.0f} %")
    # couleur saturée au-delà de ±100 % pour qu'une valeur extrême n'écrase pas les autres
    borne = 100.0

    figure = go.Figure(go.Heatmap(
        z=tableau.to_numpy(),
        x=list(tableau.columns),
        y=list(tableau.index),
        text=textes.to_numpy(),
        texttemplate="%{text}",
        textfont=dict(size=13),
        colorscale=[[0, ORANGE], [0.5, "#f4f5f6"], [1, BLEU]],
        zmin=-borne, zmax=borne, zmid=0,
        xgap=3, ygap=3,
        colorbar=dict(title="%", thickness=12, tickvals=[-100, -50, 0, 50, 100],
                      ticktext=["≤ −100", "−50", "0", "+50", "≥ +100"]),
        hovertemplate="%{y}<br>%{x}<br>Évolution de la pente : %{text}<extra></extra>",
    ))
    _mise_en_page(figure, "Vue d'ensemble : évolution de la pente par rapport à N-1", 140 + 60 * len(tableau.index))
    figure.update_yaxes(autorange="reversed", showline=False, ticks="")
    figure.update_xaxes(side="top", showline=False, ticks="")
    figure.update_layout(margin=dict(t=110))
    return figure.to_json()


def figure_detail(conn, resultat: dict, parametres: dict) -> str:
    table, colonne = db.TABLES_SERIE[resultat["serie"]]
    fenetre = parametres["fenetre_jours"]
    decalage = pd.Timedelta(days=parametres["decalage_jours"])
    date_reference = pd.Timestamp(resultat["date_reference"])
    debut_affichage = date_reference - pd.Timedelta(days=364)

    requete = (
        select(table.c.date, table.c[colonne].label("valeur"), table.c.est_fiable, table.c.anomalie)
        .where(table.c.id_produit == resultat["id_produit"], table.c.id_lieu == resultat["id_lieu"],
               table.c.date >= (debut_affichage - decalage).date(), table.c.date <= date_reference.date())
        .order_by(table.c.date)
    )
    donnees = pd.read_sql(requete, conn, parse_dates=["date"]).set_index("date")
    actuelle = donnees.loc[debut_affichage:date_reference]
    precedente = donnees.loc[debut_affichage - decalage:date_reference - decalage]
    douteux = actuelle[~actuelle["est_fiable"]]

    figure = go.Figure()
    figure.add_scatter(x=precedente.index + decalage, y=precedente["valeur"], mode="lines", name="Année N-1",
                       line=dict(color=GRIS, width=1.5, dash="dot"),
                       hovertemplate="N-1 : %{y:.0f}<extra></extra>")
    figure.add_scatter(x=actuelle.index, y=actuelle["valeur"], mode="lines", name="Année en cours",
                       line=dict(color=BLEU, width=1.8), hovertemplate="Actuel : %{y:.0f}<extra></extra>")
    figure.add_scatter(x=douteux.index, y=douteux["valeur"], mode="markers", name="Point corrigé ou reconstitué",
                       marker=dict(color=ORANGE, size=7, symbol="circle-open", line=dict(width=2)),
                       customdata=douteux["anomalie"], hovertemplate="%{customdata}<extra></extra>")

    for fin, decalage_affichage, couleur, nom in [
        (date_reference - decalage, decalage, ORANGE, "Tangente N-1"),
        (date_reference, pd.Timedelta(0), VERT, "Tangente actuelle"),
    ]:
        droite = regression(donnees["valeur"], fin, fenetre)
        if droite:
            pente, origine, debut = droite
            figure.add_scatter(x=[debut + decalage_affichage, fin + decalage_affichage],
                               y=[origine, origine + pente * (fenetre - 1)],
                               mode="lines", name=f"{nom} ({pente:+.2f} / jour)",
                               line=dict(color=couleur, width=4), hoverinfo="skip")

    figure.add_vrect(x0=date_reference - pd.Timedelta(days=fenetre - 1), x1=date_reference,
                     fillcolor=BLEU, opacity=0.06, line_width=0)

    indicateur = resultat["indicateur"]
    valeur = "non calculable" if indicateur is None or pd.isna(indicateur) else f"{indicateur * 100:+.0f} %"
    titre = f"{resultat['nom_produit']} · {resultat['nom_lieu']} : indicateur {valeur}"
    _mise_en_page(figure, titre, 430)
    figure.update_layout(hovermode="x unified")
    figure.update_yaxes(title="Unités vendues par jour" if resultat["serie"] == "demande" else "Unités en stock",
                        rangemode="tozero", gridcolor="#eef0f2", showgrid=True)
    return figure.to_json()
