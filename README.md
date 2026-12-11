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

Le front suit les rôles de l'épique 3 ; un utilisateur peut en cumuler plusieurs. Les pages accessibles à chaque rôle
sont définies dans `frontend/src/app/core/navigation.ts`, lu à la fois par le menu et par les gardes de route.

| Page | `responsable_logistique` | `responsable_donnees` | `admin` |
|---|---|---|---|
| Tableau de bord | oui | oui | oui |
| Entrepôts, Produits et stocks | oui | | |
| Suivi des imports | | oui | |
| Paramètres de calcul | | | oui |
| Analyse des tendances | consultation | | consultation et dépôt |

Les droits sont vérifiés par l'API ; le front se contente de masquer ce qui n'est pas autorisé.
L'API actuelle utilise encore les rôles `admin`, `responsable_sc` et `utilisateur_metier` : seul `admin` est reconnu
par le front tant qu'elle n'expose pas `roles` et `entrepots` dans `/api/auth/moi`.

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

Pour travailler sur le front sans backend, le mode bouchons simule l'API dans le navigateur (`src/app/core/bouchons.ts`).
La page de connexion liste alors des comptes fictifs, un par rôle, et accepte n'importe quel mot de passe :

```bash
cd frontend && npm run start:bouchons
```

## Tests

```bash
cd backend && .venv/bin/python -m pytest
cd frontend && npx ng test --watch=false
```

## Choix de sécurité

- Mots de passe hachés avec Argon2, 12 caractères minimum.
- Session JWT (8 h) dans un cookie `httpOnly`, `SameSite=Strict` : le jeton n'est jamais lisible par le JavaScript.
- Front et API servis sur la même origine par nginx : pas de CORS à ouvrir.
- Blocage temporaire après 5 échecs de connexion sur 15 minutes.
- Le compte est relu en base à chaque requête : une désactivation ou un changement de rôle s'applique immédiatement.
- Secrets dans `.env`, exclu du dépôt.
