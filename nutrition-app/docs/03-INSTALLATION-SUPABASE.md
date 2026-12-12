# Installation Phase 1 — pas à pas

## 1. Créer les tables (une seule fois)
1. Supabase → ton projet → menu de gauche **SQL Editor** → **New query**.
2. Ouvre `supabase/migrations/0001_foundations.sql`, copie **tout** le contenu, colle-le, clique **Run**.
3. Résultat attendu : « Success. No rows returned ». S'il y a une erreur, envoie-moi le message tel quel (ne relance pas deux fois : les `create` échoueraient).
4. Vérifie : **Table Editor** → tu dois voir `profiles`, `households`, `household_members`, `nutrition_profiles`, `goals`, `nutrition_targets`, `food_preferences`, `audit_log`, chacune avec l'indication « RLS enabled ».

## 2. Réglages Auth
- **Authentication → Sign In / Providers → Email** : laisse « Confirm email » activé si tu veux vérifier les adresses. ⚠️ L'envoi d'emails par défaut de Supabase est très limité (quelques mails par heure) : pour créer vos 2 comptes sans attendre, tu peux désactiver « Confirm email » le temps de l'inscription.
- **Quand vos 2 comptes sont créés** : désactive « Allow new users to sign up » (même page). Sinon n'importe qui avec l'adresse de l'app pourrait créer un compte (il ne verrait pas vos données, mais consommerait votre quota gratuit). Tu pourras le réactiver pour inviter une 3ᵉ personne.
- **Authentication → URL Configuration** : une fois l'adresse Cloudflare connue, mets-la dans **Site URL** et dans **Redirect URLs** (nécessaire pour le lien de réinitialisation du mot de passe).

## 3. Déployer sur Cloudflare (Workers + fichiers statiques)
Procédure réellement utilisée (interface Cloudflare « Workers et Pages ») :
1. **Créer une application → Depuis le dépôt Git** → dépôt `ThomasTRIVES/thomas`.
2. **Nom du projet** : `tablee` (doit être identique à `name` dans `nutrition-app/wrangler.toml`).
3. **Commande de build** : `cd nutrition-app && npm install && npm run build`
4. **Commande de déploiement** : `cd nutrition-app && npx wrangler deploy`
5. **Paramètres → Builds** : *Branche en production* = `claude/intelligent-feynman-pk2cij` ; *Jeton d'API* = un jeton valide (en créer un nouveau si « token deleted or rolled »).
6. **Aucune variable** à ajouter : l'URL Supabase et la clé publishable (publiques, protégées par RLS) sont dans `web/.env.production`.
7. Un build se lance à chaque push sur la branche de production. « Réessayer le build » rejoue l'ancien commit : après un changement de branche ou de réglages, pousser un nouveau commit.
8. **Domaines** : activer l'interrupteur *workers.dev → Production* pour rendre l'adresse accessible.

## 4. Installer sur iPhone
Ouvre l'adresse dans **Safari** → bouton Partager → **Sur l'écran d'accueil** → Ajouter.

## 5. Lancer en local (développeur)
```
npm install
npm test          # calculs nutritionnels
npm run test:db   # règles de sécurité RLS sur PostgreSQL local
npm run dev       # application sur http://localhost:5173 (copier web/.env.example en web/.env.local)
```

## Catalogue d'aliments (Phase 2a)
Le catalogue Ciqual 2025 (3 484 aliments, CC BY 4.0) est un fichier statique `web/public/data/ciqual.json`, régénérable avec `python3 data/build_ciqual.py <dossier XML> web/public/data/ciqual.json`
(fichiers `alim`, `alim_grp`, `compo` de https://zenodo.org/records/17550133). Il est mis en cache hors ligne par la PWA ; aucune table Supabase n'est nécessaire pour lui.
