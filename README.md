# GLOBALRETAIL · Module STOCK

Plateforme d'aide à la décision : dépôt d'un fichier JSON d'historique, nettoyage et normalisation des données,
calcul d'un indicateur de stock (pente actuelle comparée à la pente à t − 1 an), restitution en graphes.

| Dossier | Contenu |
|---|---|
| `frontend/` | Angular 21 (composants standalone, signals), Plotly.js, servi par nginx |
| `backend/` | FastAPI, pandas / NumPy / SciPy, Plotly, SQLAlchemy, authentification JWT |
| `docker-compose.yml` | PostgreSQL 16, backend, frontend |

## Démarrer avec Docker

```bash
cp .env.example .env    # puis remplacer chaque valeur
docker compose up --build
```

L'application est disponible sur http://localhost:8081. Au premier démarrage, un compte administrateur est créé
avec `ADMIN_EMAIL` et `ADMIN_PASSWORD`. Pour ajouter un compte :

```bash
docker compose exec backend python -m app.creer_utilisateur prenom.nom@globalretail.test "Prénom Nom" responsable_sc
```

## Rôles

| Rôle | Consulter les résultats | Déposer un fichier et lancer un calcul | Modifier les paramètres |
|---|---|---|---|
| `utilisateur_metier` | oui | non | non |
| `responsable_sc` | oui | oui | non |
| `admin` | oui | oui | oui |

Les droits sont vérifiés par l'API ; le front se contente de masquer ce qui n'est pas autorisé.

## Développer en local

```bash
docker compose up -d db

cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python data/generer_donnees.py
set -a && . ../.env && set +a
DATABASE_URL=postgresql+psycopg://stock:$POSTGRES_PASSWORD@localhost:5432/stock .venv/bin/uvicorn app.main:app --reload

cd ../frontend
npm install
npx ng serve            # http://localhost:4200, /api est relayé vers le port 8000
```

## Tests

```bash
cd backend && .venv/bin/python -m pytest
```

## Choix de sécurité

- Mots de passe hachés avec Argon2, 12 caractères minimum.
- Session JWT (8 h) dans un cookie `httpOnly`, `SameSite=Strict` : le jeton n'est jamais lisible par le JavaScript.
- Front et API servis sur la même origine par nginx : pas de CORS à ouvrir.
- Blocage temporaire après 5 échecs de connexion sur 15 minutes.
- Le compte est relu en base à chaque requête : une désactivation ou un changement de rôle s'applique immédiatement.
- Secrets dans `.env`, exclu du dépôt.
