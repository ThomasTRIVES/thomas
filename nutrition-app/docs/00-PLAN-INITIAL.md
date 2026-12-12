# Nutrition intelligente du foyer — Plan initial (Mission 1)

> Statut : **proposition, rien n'est encore construit ni déployé.**
> Ce document répond aux 6 points de la « première mission » : technologies, architecture, sources de données, difficultés (Lidl / Carrefour / Grand Frais), phases, coûts. Les 5 noms d'application sont dans `01-NOMS-ET-LOGO.md`.
>
> **Honnêteté sur les sources** : les affirmations sur les sites de magasins et sur les tarifs des services reflètent l'état de mes connaissances et **doivent être revérifiées** (conditions d'utilisation, pages tarifaires) avant de coder une intégration. Elles sont marquées ⚠️ « à vérifier ».

---

## 1. Contraintes structurantes (ce qui décide de l'architecture)

| Contrainte | Conséquence technique |
|---|---|
| iPhone + Android, installation sans store | **PWA** (Safari « Sur l'écran d'accueil »). Pas d'app native. |
| 2 comptes distincts, données privées + foyer partagé | **Postgres + RLS** avec une notion de *propriétaire* (utilisateur **ou** foyer) sur chaque table sensible. |
| Synchro temps réel (liste de courses) | **Supabase Realtime** limité aux tables utiles (liste de courses, frigo commun, planning). |
| Hors-ligne raisonnable | Cache local IndexedDB + **file d'actions (outbox) idempotente**. |
| Aucune clé secrète côté client | Toute clé (IA, APIs) dans les **secrets Edge Functions**. Le client n'a que l'URL + clé *anon* (publique par conception, protégée par RLS). |
| Prix magasins non publics | Base de prix **construite par tickets + saisie + sources ouvertes**, jamais inventée. Statut de fiabilité sur chaque prix. |
| Nutrition « jamais inventée » | Valeurs issues de **CIQUAL / Open Food Facts**, calculées par code, pas déclarées par un LLM. |
| Allergies = règle absolue | Filtre **dur** à 3 niveaux (SQL, générateur, validateur final). |

---

## 2. Architecture proposée

```
 iPhone / Android / PC (PWA)
 React + TypeScript + Vite · Tailwind · TanStack Query · Dexie (IndexedDB)
        │  HTTPS (clé anon + JWT utilisateur)
        ▼
 Cloudflare Pages (hébergement statique, HTTPS, domaine perso plus tard)
        │
        ▼
 Supabase ─ Auth (email/mot de passe, reset)
          ─ Postgres (+ RLS stricte, migrations SQL versionnées)
          ─ Storage (buckets privés : tickets, produits, recettes ; public : logos)
          ─ Realtime (liste de courses, frigo commun, planning)
          ─ Edge Functions (Deno/TypeScript) ──► Claude API (assistant, vision tickets/photos)
                                              ├► Open Food Facts / Open Prices
                                              ├► CIQUAL (import one-shot)
                                              └► ingestion catalogues/prix (cron)
          ─ pg_cron : sauvegardes logiques, purge, jobs prix
```

### Choix et justification

- **Frontend : React + TS + Vite**, PWA via `vite-plugin-pwa` (Workbox). Écosystème le plus large, bien outillé pour caméra/scan. Next.js inutile (pas de SSR nécessaire, Supabase fait le backend).
- **Hébergement : Cloudflare Pages** (gratuit, rapide, déjà un `wrangler.toml` dans ce dépôt). Vercel est équivalent ; Cloudflare évite les limites d'usage « non commercial » du plan gratuit de Vercel.
- **Backend : Supabase** comme demandé. Logique sensible uniquement en Edge Functions ; logique métier pure (calculs, solveur de menus) en **package TypeScript partagé et testé**, exécutable côté client (hors-ligne) et serveur.
- **Offline** : lecture depuis le cache (Dexie) ; écritures via outbox : chaque action a un **UUID généré côté client** → rejouable sans doublon (upsert idempotent). Conflits : *dernier écrit gagne* **par champ** (`updated_at` + `version`), et chaque article de liste de courses est une **ligne séparée** (deux personnes qui cochent deux articles ne se marchent pas dessus). Les actions qui exigent Internet (prix, IA) affichent explicitement « indisponible hors ligne ».
- **Scan code-barres** : l'API native `BarcodeDetector` n'existe pas sur Safari iOS → bibliothèque WASM (**zxing-wasm** / ZXing-js) sur flux `getUserMedia`. Fonctionne en PWA installée sur iOS 16.4+ ⚠️ à tester sur ton iPhone.
- **Reconnaissance photo / tickets** : **modèle de vision (Claude)** via Edge Function, sortie JSON structurée, **toujours suivie d'un écran de correction** avant validation. Pas d'OCR « magique » : on affiche la confiance par ligne.
- **IA assistant** : Claude API avec *tool use*. L'assistant ne modifie rien directement : il écrit des **propositions** (`ai_proposals`), l'utilisateur les **valide** (règle « actions importantes validées »). Coût maîtrisé : quota mensuel par foyer en base, modèle léger par défaut, plafond dur dans l'Edge Function, clé avec limite de dépense côté fournisseur.

### Modèle de données (résumé, schéma complet en Phase 1)

Principe clé : **chaque table de données personnelle/commune porte `owner_user_id` XOR `household_id`** (contrainte `CHECK` : exactement un des deux). C'est ce qui garantit « ne jamais mélanger stocks perso et commun » : ce sont deux jeux de lignes distincts, jamais fusionnés.

- Identité : `profiles` (1–1 `auth.users`), `households`, `household_members` (rôle, `joined_at`, `left_at` → on peut ajouter une 3ᵉ personne ou quitter le foyer sans perdre l'historique personnel).
- Nutrition : `nutrition_profiles`, `goals` (historisés, dates de validité), `nutrition_targets` (calculé + override manuel), `food_preferences` (`like|dislike|forbidden|prioritize|limit`), `allergens`.
- Catalogue : `foods` (générique, source CIQUAL), `products` (code-barres, OFF), `product_nutrition` (**avec colonne `source` : verified/estimated/manual**), `recipes`, `recipe_ingredients`, `recipe_steps`, `recipe_ratings`.
- Planning : `meal_plans`, `planned_meals`, `planned_meal_portions` (une ligne **par personne** → portions différentes), `cook_events` (repas réellement préparé).
- Stock : `inventories` (perso ou foyer), `inventory_items`, `inventory_movements` (journal : tout changement de stock est un mouvement, jamais un UPDATE muet).
- Courses : `shopping_lists`, `shopping_items` (une ligne = un article, magasin assigné).
- Magasins/prix : `stores`, `user_stores` (adresse, distance, jours habituels), `price_observations` (**append-only** : produit, magasin, prix, unité, `source`, `observed_at`, `verified`), vue `latest_prices`.
- Achats/budget : `receipts` (hash de l'image → anti-doublon), `receipt_lines`, `purchases`, `budgets` (par période, par personne ou foyer).
- Transverse : `audit_log` (historique des modifications importantes), `ai_proposals`, `ai_usage`, `notifications`, `notification_prefs`.

### Garanties mappées sur tes 12 exigences

| # | Exigence | Mécanisme |
|---|---|---|
| 1 | Jamais de prix inventés | `price_observations` n'accepte que des sources déclarées (`receipt`, `manual`, `open_prices`, `catalogue`, `estimate`) ; l'UI affiche source + date ; un prix `estimate` est étiqueté en orange. |
| 2 | Pas de nutrition inventée | `source` obligatoire ; recettes = somme des ingrédients du catalogue ; un LLM n'écrit jamais de macros. |
| 3 | Vérifié / estimé / manuel | Enum `data_source` commun prix + nutrition. |
| 4 | Pas de mélange perso/commun | `owner XOR household` + RLS + aucune requête « union » entre les deux. |
| 5 | Pas de double comptage budget | Le budget = somme de `purchases` **uniquement** ; un ticket crée au plus un achat (`receipts.image_hash` unique + `purchases.receipt_id` unique) ; la liste de courses n'est jamais une dépense. |
| 6 | Pas de déduction sans validation | Seul un `cook_event` confirmé (écran « Préparer ») écrit des `inventory_movements`. |
| 7 | Jamais d'allergène | Voir ci-dessous. |
| 8 | Portions individuelles | `planned_meal_portions` calculées par personne depuis ses cibles. |
| 9 | Modification manuelle | Tout champ calculé a un override manuel. |
| 10 | Historique | Tables append-only + `audit_log`. |
| 11 | Mode dégradé | Cache + outbox ; chaque service externe a un état `indisponible` visible. |
| 12 | Tester avant la suite | Critères d'acceptation par phase (§6), tests automatisés + test manuel sur appareils. |

**Allergènes (exigence 7), défense en profondeur** : (1) chaque ingrédient du catalogue est étiqueté (14 allergènes réglementaires UE + intolérances personnalisées) ; (2) le générateur exclut en amont (filtre dur, pas un score) ; (3) un **validateur final indépendant** re-contrôle tout planning/recette/remplacement avant affichage, y compris ce que l'IA propose, et rejette si un ingrédient est non étiqueté. Les recettes générées par IA dont un ingrédient ne correspond à aucun aliment du catalogue sont **refusées** (donc pas d'allergène « caché »). Limite à afficher : on ne garantit rien sur les produits industriels dont la composition réelle peut changer ; message « vérifie l'étiquette ».

### Calculs nutritionnels (documentés, non médicaux)

- **Métabolisme de base** : Mifflin-St Jeor par défaut ; Katch-McArdle si le % de masse grasse est renseigné.
- **Dépense journalière** : BMR × facteur d'activité (métier) + dépense des séances (MET × poids × durée), pondérée par la fréquence hebdomadaire.
- **Calories cibles** : TDEE ajusté selon l'objectif (perte −10 à −25 %, sèche plus marquée avec plancher, maintien 0, masse +5 à +15 %, recomposition ≈ maintien avec protéines hautes). **Planchers de sécurité** et avertissement si l'objectif est agressif.
- **Macros** : protéines 1,6–2,2 g/kg selon l'objectif, lipides ≥ ~0,8–1 g/kg, glucides = reste. Jours d'entraînement vs repos modulables.
- Mention permanente : « estimations, pas un avis médical ». Chaque formule est citée dans l'app (page « Méthode »).

---

## 3. Sources de données

### Nutrition / produits / codes-barres

| Source | Usage | Statut |
|---|---|---|
| **CIQUAL (ANSES)** | Composition nutritionnelle des aliments *génériques* français (poulet, riz cuit, courgette…). Base de référence pour les recettes. | Données ouvertes (licence Etalab) — import unique. ⚠️ vérifier la version courante. |
| **Open Food Facts** | Produits emballés par code-barres : nom, marque, quantité, Nutri-Score, valeurs nutritionnelles, allergènes, photo. | API publique gratuite, licence ODbL (attribution requise), User-Agent identifié demandé. Qualité hétérogène → toute fiche OFF est marquée *non vérifiée* tant qu'on ne l'a pas confirmée. |
| **Open Prices (projet OFF)** | Prix communautaires par produit/magasin. | API ouverte ; couverture inégale, souvent absente pour Grand Frais. Utilisé comme **indice**, étiqueté « communautaire ». |
| USDA FoodData Central | Secours pour aliments absents de CIQUAL. | API gratuite avec clé. |
| Claude (vision) | Lecture de ticket, photo de produit/frigo → *propositions* à corriger. | Payant à l'usage. |

### Prix et promotions des magasins — la partie difficile

Je n'ai **pas** de preuve que Lidl, Carrefour ou Grand Frais exposent une API publique de prix. État attendu (⚠️ à vérifier site par site, CGU comprises) :

| Enseigne | Ce qui existe probablement | Difficultés | Stratégie réaliste |
|---|---|---|---|
| **Lidl** | Site avec catalogue en ligne (surtout non-alimentaire), **prospectus hebdomadaires** (PDF/pages) avec promos alimentaires ; app Lidl Plus (coupons, authentifiée). | Pas de catalogue alimentaire complet de prix en ligne ; promos changent chaque semaine ; prix magasin ≠ prix en ligne ; l'app Lidl Plus est fermée (pas d'API officielle). | Ingestion du **prospectus public** (PDF → extraction par vision → *proposition* à valider) ; prix réels via **tickets** ; saisie manuelle. |
| **Carrefour** | Site/Drive avec prix **dépendant du magasin choisi** ; catalogues promo ; Open Prices partiel. | CGU interdisant généralement l'extraction automatisée ; protections anti-bot ; prix drive ≠ prix magasin ; pas d'API publique grand public connue. | **Ne pas contourner les protections.** Utiliser : tickets, saisie, catalogues promo publics (consultation manuelle ou import de PDF fourni par toi), Open Prices. Si un jour une API partenaire/affiliée est accessible, on l'ajoute comme *connecteur*. |
| **Grand Frais** | Prospectus/promos sur le site ; **pas de vente en ligne** → pas de prix produit en ligne ; produits souvent au poids/à la pièce, origine variable. | Quasi aucune donnée structurée ; prix très variables (fruits/légumes) ; équivalence produit difficile. | **Tickets + saisie manuelle** surtout ; import du prospectus ; prix « au kilo » saisis par toi en magasin (saisie en 10 s, prévue dans l'UI). |

**Conséquence assumée** : la première version de l'optimisation de magasins repose sur **ta propre base de prix** (tickets + saisie), qui devient fiable après 2–3 semaines d'usage, complétée par les promos de prospectus. L'app l'affiche honnêtement (« prix vérifié il y a 6 j » / « estimé, non vérifié »). Chaque magasin est un **connecteur** isolé (`StoreConnector`) avec un état de santé ; s'il tombe, l'app continue en mode dégradé.

Règle de conformité : je lis les CGU/robots.txt de chaque site **avant** tout connecteur automatique ; pas de contournement de CAPTCHA/anti-bot, pas de comptes partagés, requêtes rares et identifiées. Si un site l'interdit → connecteur manuel uniquement.

---

## 4. Difficultés techniques à anticiper

1. **Prix** (ci-dessus) : le plus gros risque produit ; d'où l'approche « ticket-first ».
2. **Équivalence de produits** (fromage blanc Lidl vs Carrefour vs vrac) : table `product_equivalence_groups` + comparaison au **prix au kg/L normalisé** + score nutritionnel (protéines/€, Nutri-Score) pour ne pas choisir le moins cher *par défaut*.
3. **Safari iOS** : caméra en PWA, stockage IndexedDB purgé si l'app n'est pas utilisée ~7 jours en navigateur (moins critique en PWA installée), **notifications push Web** seulement si la PWA est installée (iOS ≥ 16.4) et jamais « garanties ». → synchro depuis le serveur à chaque ouverture, rien d'essentiel stocké uniquement en local.
4. **RLS** : erreurs de politique = fuite de données. → tests SQL automatisés : « l'utilisateur B ne lit/écrit rien de A », « sorti du foyer = plus d'accès au commun ».
5. **Génération de menus** : un LLM seul est imprécis sur les macros et le budget. → **solveur déterministe** (sélection de recettes sous contraintes : macros, budget, temps, variété, stock, allergènes dur) ; le LLM crée/reformule des recettes et comprend le langage naturel, mais les **chiffres viennent du code**.
6. **Portions multiples** : mêmes ingrédients, quantités scalées par personne à partir des cibles du repas ; arrondis réalistes (pas 137,4 g de riz).
7. **Coût de déplacement vs économies** : modèle simple (distance × coût/km + valeur du temps paramétrable) ; on ne propose un magasin supplémentaire que si l'économie nette dépasse un seuil.
8. **Fiabilité de l'OCR/vision** sur tickets froissés → écran de correction obligatoire, hash d'image anti-doublon.
9. **Conservation / sécurité alimentaire** : table de durées par catégorie (sources officielles type DGAL/ANSES, ⚠️ à documenter), affichées comme indications, pas comme garantie.

---

## 5. Coûts récurrents (estimations, ⚠️ à revérifier sur les pages tarifaires)

| Poste | Démarrage | Remarque |
|---|---|---|
| Cloudflare Pages | **0 €** | Largement suffisant pour 2 utilisateurs. |
| Supabase | **0 €** (Free) puis **~25 $/mois** (Pro) | ⚠️ En Free, un projet **inactif ~1 semaine est mis en pause** et il n'y a **pas de sauvegardes automatiques** : risqué pour une app du quotidien avec tes données. Recommandation : Free pendant le développement, **Pro dès l'usage réel** (sauvegardes quotidiennes, pas de pause). Alternative gratuite : script de sauvegarde (`pg_dump` planifié) mais à surveiller toi-même. |
| IA (Claude API) | **~1–8 €/mois** à 2 personnes | Dépend de l'usage : tickets + photos (vision) coûtent plus que le texte. Plafond mensuel codé + limite de dépense sur la clé. |
| Nom de domaine | ~10–15 €/an | Optionnel au début (`*.pages.dev` fonctionne). |
| Open Food Facts / Open Prices / CIQUAL | 0 € | Don libre à OFF apprécié. |
| Apple Developer / Play Store | **0 €** | Inutile : PWA. |

Ordre de grandeur réaliste : **0 € en développement ; ~25–35 €/mois en production fiable** (dont ~25 $ pour Supabase Pro). Si tu veux rester à ~0 €, c'est possible avec Supabase Free + sauvegarde manuelle, au prix d'une pause possible après 1 semaine d'inactivité. À toi de choisir (voir questions).

---

## 6. Phases, livrables et critères d'acceptation

Chaque phase se termine par : tests automatisés verts + démonstration réelle + commit. **Je ne passe pas à la suivante sans ton feu vert.**

**Phase 0 — Identité (en parallèle, avant le design final)** : choix du nom → logo, icônes, favicon, splash, variantes clair/sombre/monochrome (SVG + PNG).

**Phase 1 — Fondations** : monorepo, projet Supabase, migrations, **RLS + tests d'isolation**, Auth (inscription, connexion, reset, sessions), profils, foyers (invitation d'un 2ᵉ compte, 3ᵉ membre possible), objectifs, moteur de calcul BMR/TDEE/macros (package testé), PWA squelette déployée sur Cloudflare Pages.
*Critère* : deux comptes réels sur deux appareils ; A ne voit rien de B ; foyer partagé visible des deux ; calculs vérifiés contre des cas de référence calculés à la main.

**Phase 2 — Nutrition** : import CIQUAL, catalogue, recettes (CRUD, photo, macros calculées), planning hebdo, portions par personne, suivi macros du jour, batch cooking, repas plaisir.
*Critère* : planning 7 j sans allergène (test sur profil allergique), portions différentes pour 2 personnes, macros = somme des ingrédients.

**Phase 3 — Frigo & courses** : stocks perso/commun, mouvements, code-barres (OFF), photo produit, liste de courses auto (déduction du stock), Realtime entre 2 téléphones, « Préparer » avec déduction validée, tickets (vision + correction), historique d'achats.
*Critère* : cocher un article sur un téléphone → visible sur l'autre en quelques secondes ; un ticket scanné deux fois ne compte qu'une fois.

**Phase 4 — Prix & budget** : modèle de prix avec sources, connecteurs (Open Prices, import prospectus, saisie rapide), comparateur au prix/kg, optimisation multi-magasins avec coût de déplacement, budgets perso/foyer/périodes, graphiques, économies promos.
*Critère* : aucun prix sans source+date ; budget = somme des achats, sans doublon.

**Phase 5 — IA** : assistant avec outils (lire stock/objectifs/prix, proposer planning/liste), propositions à valider, remplacement d'un repas, recettes avec les restes, quotas et suivi des coûts.
*Critère* : aucune modification sans validation ; allergène jamais proposé (jeu de tests adverses) ; dégradation propre sans API.

**Phase 6 — Finitions** : design premium complet, offline + résolution de conflits, notifications (peu nombreuses, configurables), sécurité (revue RLS, secrets), performance, tests sur iPhone et Android réels.

---

## 7. Ce dont j'ai besoin de toi (et ce que je ne ferai pas seul)

- Compte **Supabase** (gratuit pour commencer) → créer un projet et me donner l'URL + clé *anon* ; la clé *service_role* **ne doit jamais** transiter dans le chat : elle ira directement dans les secrets (je te guiderai pas à pas).
- Compte **Cloudflare** (déploiement Pages). Mon environnement dispose d'un accès Cloudflare, mais je ne déclarerai « déployé » qu'après vérification réelle.
- **Clé API Anthropic** (pour la phase 5, pas avant) avec limite de dépense mensuelle.
- Tes **2 profils** (pour calibrer les tests) et les adresses/jours des magasins, quand on y sera.
- Pour tester sur iPhone/Android réels : c'est toi qui ouvres l'URL ; je ne peux pas tester sur ton téléphone.
