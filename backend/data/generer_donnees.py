"""Génère un jeu de démonstration pour le module STOCK, avec des défauts volontaires à nettoyer."""
import json
import math
import random
from datetime import date, timedelta
from pathlib import Path

random.seed(42)

DEBUT = date(2024, 9, 1)
FIN = date(2026, 10, 31)
SORTIE = Path(__file__).with_name("donnees_stock.json")

FOURNISSEURS = [
    {"id_fournisseur": "F01", "nom": "Shenzhen Audio Co.", "pays": "Chine"},
    {"id_fournisseur": "F02", "nom": "Lumina GmbH", "pays": "Allemagne"},
    {"id_fournisseur": "F03", "nom": "Dhaka Textile Ltd", "pays": "Bangladesh"},
]
DELAI_FOURNISSEUR = {"F01": 35, "F02": 10, "F03": 40}

PRODUITS = [
    {"id_produit": "P001", "sku": "ELEC-CASQ-01", "nom": "Casque Bluetooth", "categorie": "Électronique", "id_fournisseur": "F01"},
    {"id_produit": "P002", "sku": "MAIS-LAMP-07", "nom": "Lampe de bureau LED", "categorie": "Maison", "id_fournisseur": "F02"},
    {"id_produit": "P003", "sku": "MODE-VEST-12", "nom": "Veste coupe-vent", "categorie": "Mode", "id_fournisseur": "F03"},
    {"id_produit": "P004", "sku": "LOIS-JEU-03", "nom": "Jeu de société familial", "categorie": "Loisirs", "id_fournisseur": "F01"},
]

LIEUX = [
    {"id_lieu": "L01", "nom": "Entrepôt Lyon", "type": "entrepot", "pays": "France", "region": "Europe"},
    {"id_lieu": "L02", "nom": "Entrepôt Hambourg", "type": "entrepot", "pays": "Allemagne", "region": "Europe"},
    {"id_lieu": "L03", "nom": "Centre Newark", "type": "centre_distribution", "pays": "États-Unis", "region": "Amérique du Nord"},
]
FACTEUR_LIEU = {"L01": 1.0, "L02": 0.8, "L03": 1.3}

# pics saisonniers : (jour de l'année, largeur en jours, amplitude)
PROFILS = {
    "P001": {"base": 40, "tendance": 0.25, "pics": [(332, 25, 1.2)]},
    "P002": {"base": 25, "tendance": 0.05, "pics": [(15, 60, 0.3)]},
    "P003": {"base": 30, "tendance": -0.15, "pics": [(90, 30, 0.6), (280, 30, 0.8)]},
    "P004": {"base": 20, "tendance": 0.0, "pics": [(350, 18, 2.0)]},
}

# ruptures de tendance sur octobre 2026 pour que l'indicateur ait quelque chose à détecter
EVENEMENTS = [
    ("P002", "L02", date(2026, 10, 1), date(2026, 10, 31), 1.0),
    ("P003", "L01", date(2026, 10, 1), date(2026, 10, 31), -0.6),
]


def demande_theorique(id_produit, id_lieu, jour):
    profil = PROFILS[id_produit]
    annees = (jour - DEBUT).days / 365
    jour_annee = jour.timetuple().tm_yday
    saison = 0.0
    for centre, largeur, amplitude in profil["pics"]:
        ecart = abs(jour_annee - centre)
        ecart = min(ecart, 365 - ecart)
        saison += amplitude * math.exp(-((ecart / largeur) ** 2))
    niveau = profil["base"] * FACTEUR_LIEU[id_lieu] * (1 + profil["tendance"] * annees) * (1 + saison)
    for produit, lieu, debut, fin, variation in EVENEMENTS:
        if produit == id_produit and lieu == id_lieu and jour >= debut:
            niveau *= 1 + variation * min((jour - debut).days / (fin - debut).days, 1)
    return niveau


def simuler():
    jours = [DEBUT + timedelta(days=i) for i in range((FIN - DEBUT).days + 1)]
    historique, ventes, mouvements, ruptures, commandes = [], [], [], [], []

    for produit in PRODUITS:
        id_p, id_f = produit["id_produit"], produit["id_fournisseur"]
        delai = DELAI_FOURNISSEUR[id_f]
        for lieu in LIEUX:
            id_l = lieu["id_lieu"]
            base = PROFILS[id_p]["base"] * FACTEUR_LIEU[id_l]
            stock = round(base * (delai + 30))
            demandes_recentes = [base] * 28
            en_attente = []
            rupture_ouverte = None

            for jour in jours:
                for commande in [c for c in en_attente if c["arrivee"] == jour]:
                    stock += commande["quantite"]
                    commande["ligne"]["date_livraison_reelle"] = jour.isoformat()
                    commande["ligne"]["statut"] = "livree"
                    mouvements.append({"id_produit": id_p, "id_lieu": id_l, "date": jour.isoformat(),
                                       "type": "entree", "quantite": commande["quantite"]})
                    en_attente.remove(commande)

                demande = round(demande_theorique(id_p, id_l, jour) * random.lognormvariate(0, 0.15))
                vendu = min(demande, stock)
                stock -= vendu
                demandes_recentes = demandes_recentes[1:] + [demande]
                ventes.append({"id_produit": id_p, "id_lieu": id_l, "date": jour.isoformat(), "quantite": vendu})
                if vendu:
                    mouvements.append({"id_produit": id_p, "id_lieu": id_l, "date": jour.isoformat(),
                                       "type": "sortie", "quantite": vendu})
                historique.append({"id_produit": id_p, "id_lieu": id_l, "date": jour.isoformat(), "quantite_stock": stock})

                if stock == 0 and rupture_ouverte is None:
                    rupture_ouverte = {"id_produit": id_p, "id_lieu": id_l, "date_debut": jour.isoformat(), "date_fin": None}
                    ruptures.append(rupture_ouverte)
                elif stock > 0 and rupture_ouverte is not None:
                    rupture_ouverte["date_fin"] = (jour - timedelta(days=1)).isoformat()
                    rupture_ouverte = None

                moyenne = sum(demandes_recentes) / len(demandes_recentes)
                en_cours = sum(c["quantite"] for c in en_attente)
                if stock + en_cours < moyenne * (delai + 21):
                    quantite = round(moyenne * 50)
                    arrivee = jour + timedelta(days=delai + random.randint(-3, 8))
                    ligne = {"id_fournisseur": id_f, "id_produit": id_p, "id_lieu": id_l,
                             "date_commande": jour.isoformat(),
                             "date_livraison_prevue": (jour + timedelta(days=delai)).isoformat(),
                             "date_livraison_reelle": None, "quantite": quantite, "statut": "en_cours"}
                    commandes.append(ligne)
                    en_attente.append({"arrivee": arrivee, "quantite": quantite, "ligne": ligne})

    for i, ligne in enumerate(ventes, 1):
        ligne["id_vente"] = f"V{i:06d}"
    for i, ligne in enumerate(mouvements, 1):
        ligne["id_mouvement"] = f"M{i:06d}"
    for i, ligne in enumerate(ruptures, 1):
        ligne["id_rupture"] = f"R{i:04d}"
    for i, ligne in enumerate(commandes, 1):
        ligne["id_commande"] = f"C{i:05d}"
    return historique, ventes, mouvements, ruptures, commandes


def echantillon(lignes, part=None, nombre=None, filtre=None):
    candidats = [i for i, l in enumerate(lignes) if filtre is None or filtre(l)]
    return random.sample(candidats, nombre if nombre is not None else int(len(candidats) * part))


def degrader(lignes, champ, nb_negatifs, nb_doublons, cle_orpheline, valeur_orpheline):
    """Injecte les défauts typiques d'un export réel."""
    for i in echantillon(lignes, part=0.015):
        lignes[i]["date"] = date.fromisoformat(lignes[i]["date"]).strftime("%d/%m/%Y")
    for i in echantillon(lignes, part=0.02):
        lignes[i][champ] = f"{lignes[i][champ]:,}".replace(",", " ")
    for i in echantillon(lignes, part=0.04):
        lignes[i]["id_produit"] = f" {lignes[i]['id_produit'].lower()} "
    for i in echantillon(lignes, nombre=8, filtre=lambda l: isinstance(l[champ], int) and l[champ] > 0):
        lignes[i][champ] *= 15
    for i in echantillon(lignes, nombre=nb_negatifs, filtre=lambda l: isinstance(l[champ], int) and l[champ] > 0):
        lignes[i][champ] = -lignes[i][champ]
    for i in echantillon(lignes, part=0.01):
        lignes[i][champ] = None
    for i in echantillon(lignes, nombre=2):
        lignes[i]["date"] = "2026-13-45"

    retirees = set(echantillon(lignes, part=0.008))
    lignes[:] = [l for i, l in enumerate(lignes) if i not in retirees]
    lignes.extend(dict(lignes[i]) for i in echantillon(lignes, nombre=nb_doublons))
    for i in echantillon(lignes, nombre=3):
        orpheline = dict(lignes[i])
        orpheline[cle_orpheline] = valeur_orpheline
        lignes.append(orpheline)


def main():
    historique, ventes, mouvements, ruptures, commandes = simuler()

    # trou de 12 jours : trop long pour être reconstitué par interpolation
    trou = {(date(2026, 3, 1) + timedelta(days=i)).isoformat() for i in range(12)}
    historique = [l for l in historique
                  if not (l["id_produit"] == "P004" and l["id_lieu"] == "L02" and l["date"] in trou)]

    degrader(historique, "quantite_stock", nb_negatifs=25, nb_doublons=15, cle_orpheline="id_lieu", valeur_orpheline="L099")
    degrader(ventes, "quantite", nb_negatifs=10, nb_doublons=12, cle_orpheline="id_produit", valeur_orpheline="P999")

    donnees = {
        "produits": PRODUITS,
        "lieux": LIEUX,
        "ventes": ventes,
        "historique_stocks": historique,
        "mouvements_stock": mouvements,
        "ruptures_stock": ruptures,
        "commandes_fournisseurs": commandes,
        "fournisseurs": FOURNISSEURS,
        "objectifs_prediction": {
            "serie": "demande",
            "fenetre_jours": 28,
            "decalage_jours": 365,
            "seuil_alerte": 0.25,
            "imputation_max_jours": 5,
        },
    }
    SORTIE.write_text(json.dumps(donnees, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{SORTIE.name} : {len(historique)} lignes de stock, {len(ventes)} ventes, "
          f"{len(mouvements)} mouvements, {len(ruptures)} ruptures, {len(commandes)} commandes")


if __name__ == "__main__":
    main()
