# Mettre l'application sur Cloudflare Pages et sur le téléphone

L'app est une **PWA statique** : Cloudflare l'héberge gratuitement en HTTPS (obligatoire pour l'appareil photo et le mode hors-ligne). Aucun serveur à gérer.

## Option A0 — parcours « Workers » (écran actuel de Cloudflare) — celui à utiliser
Dans le formulaire du dépôt `ThomasTRIVES/thomas` :
- **Nom du projet** : `room-design-studio`
- **Commande de build** : `cd room-design-studio && npm install && npm run build`
- **Déployer la commande** : `npx wrangler deploy` (déjà rempli)
- **Commande d'aperçu** : laisser `npx wrangler preview` ou vider
- **Branche de production** (Paramètres → Builds → Branch control, après création) : `claude/awesome-hypatia-wox4ky`
Le fichier `wrangler.toml` à la racine du dépôt indique à Cloudflare où sont les fichiers (`room-design-studio/dist`).

## Option A — parcours « Pages » (ancien) : connexion GitHub (aucun mot de passe à partager)
1. Cloudflare → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → choisir le dépôt `thomas`.
2. Réglages de build :
   - **Production branch** : `claude/awesome-hypatia-wox4ky` (ou `main` après fusion)
   - **Root directory** : `room-design-studio`
   - **Build command** : `npm run build`
   - **Build output directory** : `dist`
   - Variable d'environnement : `NODE_VERSION` = `22`
3. **Save and Deploy**. L'URL sera du type `https://room-design-studio.pages.dev`. Chaque `git push` redéploie.

## Option B — en ligne de commande depuis ton PC
```bash
cd room-design-studio
npm install
npx wrangler login        # ouvre le navigateur, tu te connectes à Cloudflare
npm run deploy            # build + wrangler deploy
```

## Installer sur le téléphone
- **iPhone (Safari)** : ouvrir l'URL → bouton Partager → **Sur l'écran d'accueil**.
- **Android (Chrome)** : menu ⋮ → **Installer l'application**.
L'icône s'ouvre en plein écran. Après la première ouverture, l'app **fonctionne hors-ligne**. Dans l'onglet *Photos*, **Prendre une photo** et **Filmer la pièce** ouvrent directement l'appareil photo.

## À savoir
- Les projets et photos sont stockés **sur l'appareil** (IndexedDB) : le téléphone et le PC ont chacun leurs données. Pour passer de l'un à l'autre : *Exporter → Envoyer / partager…* (projet complet avec photos), puis *Importer un projet* sur l'autre appareil.
- Si tu efface les données du navigateur/de Safari, les projets disparaissent : exporte régulièrement.
- Synchronisation automatique téléphone ↔ PC possible plus tard avec Cloudflare (Pages Functions + R2/D1, plan gratuit suffisant) ; non implémentée à ce stade.
