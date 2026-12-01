"""Crée un compte : python -m app.creer_utilisateur email@exemple.fr "Nom Prénom" responsable_sc

Le mot de passe est demandé au clavier, ou lu dans la variable d'environnement MOT_DE_PASSE.
"""
import argparse
import getpass
import os
import sys

from sqlalchemy.exc import IntegrityError

from . import auth, db


def main():
    parser = argparse.ArgumentParser(description="Créer un compte utilisateur du module STOCK")
    parser.add_argument("email")
    parser.add_argument("nom")
    parser.add_argument("role", choices=list(auth.ROLES))
    args = parser.parse_args()

    mot_de_passe = os.getenv("MOT_DE_PASSE")
    if not mot_de_passe:
        mot_de_passe = getpass.getpass("Mot de passe : ")
        if getpass.getpass("Confirmation : ") != mot_de_passe:
            sys.exit("Les deux saisies ne correspondent pas.")

    db.creer_tables()
    try:
        with db.engine.begin() as conn:
            auth.creer_utilisateur(conn, args.email, args.nom, args.role, mot_de_passe)
    except ValueError as exc:
        sys.exit(str(exc))
    except IntegrityError:
        sys.exit(f"Un compte existe déjà pour {args.email}.")
    print(f"Compte créé : {args.email} ({auth.ROLES[args.role]})")


if __name__ == "__main__":
    main()
