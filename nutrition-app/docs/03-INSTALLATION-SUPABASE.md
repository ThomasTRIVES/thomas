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

## 3. Déployer sur Cloudflare Pages
1. dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git** → dépôt `thomastrives/thomas`.
2. **Production branch** : `claude/intelligent-feynman-pk2cij` (tant que rien n'est fusionné dans `main`).
3. **Root directory** : `nutrition-app` — **Build command** : `npm install && npm run build` — **Build output directory** : `web/dist`.
   (Racine `nutrition-app` car l'application utilise le package partagé `packages/core`.)
4. **Environment variables** (production) :
   - `VITE_SUPABASE_URL` = `https://puchleflrtvjtdriggtb.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = la clé `sb_publishable_…`
   - `NODE_VERSION` = `22`
5. **Save and Deploy**, puis envoie-moi l'adresse `https://xxx.pages.dev`.

## 4. Installer sur iPhone
Ouvre l'adresse dans **Safari** → bouton Partager → **Sur l'écran d'accueil** → Ajouter.

## 5. Lancer en local (développeur)
```
npm install
npm test          # calculs nutritionnels
npm run test:db   # règles de sécurité RLS sur PostgreSQL local
npm run dev       # application sur http://localhost:5173 (copier web/.env.example en web/.env.local)
```
