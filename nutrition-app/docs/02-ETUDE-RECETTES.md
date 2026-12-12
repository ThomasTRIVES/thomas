# Étude — moteur de recherche de recettes et bibliothèque de sources

> Décisions déjà prises : nom **Tablée** ; Supabase **gratuit** ; pas de clé Anthropic (application autonome).
> Méthode : recherches web du 12/12/2026. Les chiffres venant d'agrégateurs tiers sont marqués ⚠️ et doivent être **confirmés sur la page officielle avant tout développement dépendant** d'une API.

## 1. Constat principal (à lire avant le tableau)

1. **Aucune API gratuite ne donne « des milliers de recettes complètes, stockables, avec macros fiables ».** Les API de recettes sérieuses sont soit payantes, soit gratuites mais minuscules/limitées, et leurs conditions interdisent généralement de copier la base chez soi.
2. Les chiffres de macros des sources externes sont de qualité variable. Ta règle « ne jamais présenter une estimation comme vérifiée » impose de **recalculer** les macros depuis CIQUAL/Open Food Facts chaque fois que c'est possible, et d'étiqueter la provenance.
3. « Autonome » (pas de clé Anthropic) est compatible avec le projet, mais change la façon d'obtenir de la variété : voir §5.

## 2. Tableau comparatif des sources

| Source | Type | Gratuit ? | Ingrédients + quantités | Photo | Instructions | Macros | Stockage autorisé | Verdict |
|---|---|---|---|---|---|---|---|---|
| **TheMealDB** | API recettes (≈ quelques centaines, cuisine du monde, peu « fitness ») | Clé de test « 1 » : gratuit pour tests/projets personnels (doc officielle). Clé « supporter » payante pour usage public/V2 (⚠️ prix variable selon les sources) | Oui (mesures en texte libre, peu normalisées) | Oui | Oui | **Non** | À vérifier dans les CGU ; usage personnel OK | ✅ Utile pour la variété, peu pour la nutrition sportive. Macros à calculer nous-mêmes. |
| **Spoonacular** | API recettes + nutrition, recherche par macros, par ingrédients | Plan gratuit ⚠️ ~50 points/jour (une recherche avec nutrition coûte plusieurs points → quelques recherches/jour) ; payants ⚠️ ~29 $ / 79 $ / 149 $ par mois | Oui, structurés | Oui | Oui | Oui (calculées par eux) | ⚠️ Cache limité par les CGU, attribution/lien exigés | ⚠️ La plus adaptée fonctionnellement (recherche par macros/frigo), mais le gratuit est très limité. |
| **Edamam Recipe Search** | API recettes + filtres régimes/allergies | ⚠️ Informations contradictoires : page officielle actuelle montre surtout des plans payants (à partir de ~9 $/mois), une page « retirée » montre un gratuit | Liste d'ingrédients ; **instructions non fournies** : renvoi vers le site d'origine | Oui | **Non** (lien source) | Oui | Restreint | ⚠️ À confirmer par écrit (api@edamam.com). Intéressant pour les filtres, mais renvoie vers des sites tiers. |
| **Open Food Facts** | Produits emballés | Oui (ODbL, attribution) | n/a | Oui | n/a | Oui (non vérifiées) | Oui (ODbL) | ✅ Déjà prévu pour le frigo/code-barres. **Pas une source de recettes.** |
| **CIQUAL (ANSES)** | Composition d'aliments génériques | Oui (ouvert) | n/a | n/a | n/a | Oui, référence française | Oui | ✅ **Base de calcul des macros.** |
| **Open Library** | Catalogue de livres | Oui. Doc officielle : 1 req/s par défaut, 3 req/s si User-Agent avec nom d'app + contact | n/a | Couvertures | Descriptions | n/a | Références bibliographiques seulement | ✅ Bibliothèque de livres, gratuit. |
| **Google Books API** | Catalogue de livres | Gratuit avec clé et quota (⚠️ quota non confirmé) | n/a | Couvertures | Descriptions + liens | n/a | Métadonnées/liens seulement ; pas de contenu intégral | ✅ Complément à Open Library (meilleure couverture francophone). Clé = secret serveur. |
| **Recettes importées par URL** (schema.org/Recipe) | Page web choisie par l'utilisateur | Gratuit | Oui (JSON-LD présent sur la plupart des sites) | Lien | Selon site | Rarement fiables → recalculées | Usage **personnel**, avec lien source | ✅ Seul moyen réaliste d'avoir « des milliers de recettes » sans API : **l'utilisateur colle un lien**, Tablée l'ajoute à sa bibliothèque, lien d'origine conservé. Voir §4 (limites juridiques). |
| **Recettes personnelles / CustomRecipeProvider** | Saisies par vous | Gratuit | Oui | Oui | Oui | Calculées (CIQUAL) | Oui | ✅ Fiable à 100 %. |
| **Recettes générées localement** | Moteur de combinaison + IA gratuite | Gratuit (voir §5) | Oui | Pas de photo réelle | Oui | **Calculées exactement** | Oui | ✅ Illimité et sans droit d'auteur ; qualité culinaire à contrôler. |

Ce que je **n'ai pas** trouvé : une API officielle de recettes françaises (Marmiton, 750g, Cuisine AZ, etc.) — aucune ne propose d'API publique à ma connaissance, donc **pas d'intégration automatique**, seulement l'import manuel par lien.

## 3. Sources spécialisées (liste à consulter / importer par lien, pas à aspirer)

Aucune de ces sources n'a été validée côté licence ; statut = « lien + import manuel à l'unité ».

| Source | URL | Spécialité | Langue | API ? |
|---|---|---|---|---|
| Conseil Sport Decathlon | conseilsport.decathlon.fr | Recettes de sportifs conçues avec des diététiciennes | FR | Non connue |
| Darwin Nutrition | darwin-nutrition.fr | Nutrition sportive, articles de Maxime Mességué | FR | Non connue |
| Optimum Nutrition (blog recettes) | optimumnutrition.com/fr-fr | Recettes protéinées (site de marque → regard critique) | FR/EN | Non connue |
| Fitnessboutique blog | fitnessboutique.fr | Recettes hyperprotéinées | FR | Non connue |
| (à compléter en phase 4 de la fonctionnalité) | — | Nutritionnistes / coachs / blogs économiques | FR/EN | — |

Les résultats de recherche n'ont pas permis de séparer proprement « sèche » et « prise de masse » : ce classement sera fait **par les macros calculées**, pas par l'étiquette du site.

## 4. Livres de référence (références bibliographiques uniquement)

Trouvés dans la recherche (à vérifier : édition, disponibilité) :
- *Les 100 recettes du sportif* — Nouchka Simic (Marabout) : recettes avec variantes prise de masse / perte de poids.
- *Objectif protéines* — Maxime Mességué (avec Bastien Petit) : ≈ 130 recettes, protéines indiquées.
- *Diététique de la musculation* — Olivia Meeus (Amphora) : référence théorique, ⚠️ possiblement épuisé.
- *Alimentation musclée* (éd. Leclerc) : programmes sèche/masse.

Open Library et Google Books fournissent titre, auteur, couverture, description, lien : **jamais le contenu**. La bibliothèque personnelle enregistre la fiche + un lien d'achat/éditeur. On ne reproduit **aucune recette de livre payant**.

## 5. Choix « autonome » : sans clé Anthropic

Sans modèle de langage, voici ce qui reste possible et ce qui ne l'est plus :

| Fonction | Sans LLM | Avec un LLM gratuit |
|---|---|---|
| Recherche/filtre/classement/planning/portions/courses/budget | ✅ 100 % code déterministe | idem |
| Macros d'une recette | ✅ calcul CIQUAL | idem |
| Assistant en langage naturel (« remplace le dîner de mercredi ») | ⚠️ limité à des commandes guidées / règles | ✅ |
| Adaptation de recette (700 → 500 kcal, 45 g protéines) | ✅ possible par **solveur** (substitutions d'ingrédients prédéfinies + ajustement de quantités) | meilleure reformulation |
| Lecture de ticket / photo | ✅ code-barres + saisie ; ❌ OCR de qualité | ✅ avec modèle de vision |
| Traduction FR↔EN des recherches | dictionnaire d'ingrédients intégré | ✅ |

**Proposition** : le cœur fonctionne **sans aucun LLM**. En option, un **modèle gratuit via Cloudflare Workers AI** (⚠️ 10 000 « neurons » gratuits/jour partagés entre modèles, mais le tarif des modèles de vision n'est pas confirmé, et Cloudflare évoque un changement de facturation) pour l'assistant, la traduction et le ticket. Si le quota est dépassé ou l'IA absente → mode manuel/guidé, jamais de panne. Coût : 0 €. Tu avais déjà un accès Cloudflare ; je vérifierai l'état réel du quota avant de promettre quoi que ce soit.

## 6. Droits d'auteur : règles appliquées

1. Données autorisées à être **conservées** : recettes personnelles, recettes générées, CIQUAL, OFF (ODbL), métadonnées de livres (références).
2. Données **affichées à la demande, non stockées** : réponses des API tierces dont les CGU interdisent le cache (vérifiées une par une avant d'activer le cache ; par défaut `cache = off`).
3. **Import par lien** : l'utilisateur choisit une page ; Tablée lit les données structurées (schema.org) et enregistre une **copie personnelle privée** avec lien d'origine, auteur et date. Pas de partage public, pas de crawl, pas d'import en masse, respect du `robots.txt`. ⚠️ Zone juridique grise (copie privée) : je recommande de stocker ingrédients/quantités et de **résumer les étapes ou garder le lien** plutôt que de recopier le texte intégral.
4. Chaque fiche affiche : source, auteur, lien, licence, **provenance des macros** (`source` / `calculé par Tablée` / `estimé`).
5. Chaque connecteur a : quota, compteur de coût, interrupteur `enabled`, journal d'appels, état de santé.

## 7. Architecture proposée

```
Edge Function recipes-search  ──►  SearchOrchestrator
                                     ├─ LocalLibraryProvider      (Postgres : perso + foyer + générées)  [toujours actif]
                                     ├─ CustomRecipeProvider      (saisies)                              [toujours actif]
                                     ├─ UrlImportProvider         (schema.org, à l'unité)
                                     ├─ TheMealDBProvider         (gratuit, optionnel)
                                     ├─ SpoonacularProvider       (optionnel, désactivé par défaut)
                                     ├─ EdamamProvider            (optionnel, désactivé par défaut)
                                     └─ BookCatalogProvider       (Open Library + Google Books)
                                  OpenFoodFactsProvider → produits, pas recettes
```

- Interface commune : `search(query, filters, page)`, `get(id)`, `capabilities` (macros fournies ? instructions ? cache autorisé ?), `quota()`.
- **Format normalisé** `NormalizedRecipe` : ingrédients parsés (`quantité`, `unité`, `aliment_ciqual_id`), `nutrition { values, provenance }`, `source { provider, url, author, license }`, `cacheable`.
- **Rapprochement ingrédients** : chaque ingrédient externe est relié à un aliment CIQUAL ; sinon la recette est marquée « macros non vérifiables » et reste affichable mais **exclue** du planning automatique et du filtre allergènes strict.
- **Détection des doublons** : empreinte (titre normalisé + ensemble d'ingrédients) + URL canonique.
- **Score de pertinence** (code, pas LLM) : objectif (macros vs cibles du profil), budget, stock, temps, préférences, variété récente, fiabilité de la source, pondérés et **expliqués** à l'écran.
- **Adapter une recette** : solveur d'optimisation sur les quantités et substitutions (table de substitutions avec équivalences nutritionnelles) → recalcul exact, diff visible (« +1 blanc de poulet, −2 c. à s. d'huile »), lien d'origine conservé. L'IA gratuite, si disponible, ne fait que reformuler.
- Tables ajoutées : `recipe_sources`, `external_recipe_refs`, `recipe_imports`, `recipe_collections`, `user_recipes`, `recipe_shares`, `provider_config`, `provider_call_log`, `book_references`, `user_books`.

## 8. Coûts estimés par niveau d'usage

| Niveau | Combinaison | Coût / mois |
|---|---|---|
| **A — Démarrage (recommandé)** | Bibliothèque locale + recettes perso + import par lien + générateur local + TheMealDB (clé test) + Open Library + Google Books + OFF + CIQUAL | **0 €** |
| B — Recherche par macros plus riche | + Spoonacular gratuit (très limité, quelques recherches/jour) | **0 €** mais frustrant |
| C — Moteur externe confortable | + Spoonacular payant ⚠️ ~29 $/mois | ~29 $ |
| D — Gros volume / macros fiables garanties par un tiers | + Edamam payant ⚠️ 9 → 99 $/mois | 9–99 $ |

## 9. Recommandation

Démarrer au **niveau A** : 0 €, juridiquement propre, et conforme à ton exigence « ne jamais inventer de macros » puisque tout est recalculé depuis CIQUAL. La variété vient de : (1) recettes importées par lien, (2) recettes personnelles, (3) **générateur de recettes** par gabarits (protéine + féculent + légume + sauce) dont les macros sont exactes, (4) TheMealDB pour l'inspiration mondiale. Les API payantes sont des **connecteurs désactivés par défaut**, activables plus tard sans refonte.

Je n'écris **aucun** code dépendant d'une API payante sans ton accord explicite.

## 10. Séquencement

Cette fonctionnalité s'insère après la Phase 2 (catalogue CIQUAL + recettes + planning) :
- 2a : catalogue CIQUAL, `NormalizedRecipe`, recettes perso, calcul de macros.
- 2b : moteur de recherche local + filtres + score.
- 2c : import par lien, TheMealDB, livres.
- 2d : adaptation de recettes (solveur) + lien frigo/courses.
- 2e : connecteurs payants, uniquement si tu les demandes.

## Sources consultées
- Edamam : developer.edamam.com (pages Recipe Search / Meal Planner), apis.io/plans/edamam
- Spoonacular : spoonacular.com/food-api, apis.io/plans/spoonacular
- TheMealDB : themealdb.com/documentation
- Open Library : openlibrary.org/developers/api
- Supabase : supabase.com/docs/guides/platform/free-project-pausing
- Cloudflare Workers AI : developers.cloudflare.com/workers-ai/platform/pricing
- Livres/sites : darwin-nutrition.fr, conseilsport.decathlon.fr, livres-medicaux.com
