# DOSSIER CENTRAL — Architecture intérieure de Thomas

> Source de vérité du projet. Mis à jour à chaque échange. Légende : ✅ mesuré/confirmé · ⚠️ estimé · ❓ inconnu · 💡 idée.

## 1. Projets en cours
| # | Projet | Statut | Prochaine action |
|---|--------|--------|------------------|
| 1 | Chambre actuelle | 🟡 en attente de données | Photos + cotes (voir `03_APPARTEMENT_ACTUEL/CHAMBRE/QUESTIONNAIRE.md`) |
| 2 | Mur maillots (50×70) | 🟡 calculateur prêt, cotes du mur manquantes | Dimensions du mur |
| 3 | Salon / cuisine / autres | ⚪ pas démarré | — |
| 4 | Future maison | ⚪ collecte d'inspirations | Constituer la bibliothèque |

## 2. Style décoratif
Pas encore défini : se construit à partir des captures Pinterest. Voir `01_STYLE_ET_IDENTITE/IDENTITE_VISUELLE.md`.

## 3. Collection de maillots de handball
- ✅ 4 maillots personnels, 8 maillots de joueurs (+1 prochainement) → **12 aujourd'hui, 13 bientôt**
- ✅ Format cadre : **50 × 70 cm** (orientation portrait/paysage ❓)
- Détail et calculs : `04_COLLECTION_MAILLOTS/`

## 4. Dimensions des pièces
| Pièce | Longueur | Largeur | Hauteur plafond | Statut |
|-------|----------|---------|-----------------|--------|
| Chambre (enveloppe) | ✅ 446 cm (mur fenêtre) | ✅ 350 cm (mur couloir), ±2 cm | ⚠️ 200 cm (à confirmer) | 4,46 × 3,50 = 15,6 m² ≈ 16 m² ✅ cohérent |
| Mur principal chambre (maillots) | ✅ 243 cm | ✅ 200 cm | — | vide, aucune prise/ouverture |

Éléments contraignants à relever (portes, fenêtres, radiateurs, prises, interrupteurs, plinthes) : voir le questionnaire.

## 5. Préférences et contraintes
- Budget : ❓
- ✅ Propriétaire, perçage autorisé
- ✅ Cadres en portrait, 50×70 = intérieur visible du maillot (cadre extérieur plus grand)
- À renseigner au fil de l'eau.

## 5b. Existant dans la chambre (observé, cotes ⚠️ estimées)
- ✅ Lit **IKEA 200 × 200 cm** · armoire **IKEA** (PAX, cotes ❓) · meuble à chaussures **sur mesure (fait par son grand-père)**, cotes ❓ · fauteuil = à enlever
- Mesures reçues (±2 cm) : mur fenêtre **4,46 m** · mur couloir **3,50 m** · mur de gauche **1,49 m** · « mur vidéo pro » **2,75 m** · bureau **0,89 m** · mur miroir 2,43 m. ❓ Les 4 dernières ne s'additionnent pas de façon évidente → plan à confirmer (croquis demandé).
- Armoire blanche type PAX ~100–120 × ~230 cm · meuble bois massif ~130–140 × ~140 cm · miroir cadre noir · 8 casquettes murales · sol vinyle clair · murs blancs + un mur gris · cadres maillots noirs fins

## 6. Décisions prises
- Cadres en portrait.
- **Mur A = mur à côté du miroir (243 × 200 cm)** : 4 maillots de joueurs déjà encadrés (5, 23, 17, 48). Il reste de la place pour une 2e rangée (max 4×2 = 8 si baguette ≤ 1 cm).
- **Mur B = mur à côté du lit** : 2 maillots déjà encadrés (28 TRIVES, 4) ; destiné aux **4 maillots personnels**. Cotes ❓.
- On **garde tout** (PAX, meuble bois sur mesure, miroir, banquette, commode…) **sauf le fauteuil qui traîne**.

## 7. Idées à approfondir
- 💡 Distinguer visuellement maillots perso / joueurs (couleur de passe-partout, ligne d'accroche, bloc séparé).
- 💡 Bandeau LED / rail de spots sur le mur d'exposition.
- 💡 Étagère-vitrine pour ballons, trophées, billets de match.

## 8. Journal des échanges
- 2026-12-07 : création de l'arborescence, du calculateur de mur et du questionnaire chambre.
- 2026-12-07 (2) : mur principal 243×200 cm reçu ; calcul : max 8 cadres sur ce mur. Plans SVG dans `06_PLANS_2D/chambre/`.
- 2026-12-07 (3) : photo + vidéo reçues (`03_APPARTEMENT_ACTUEL/CHAMBRE/ANALYSE_PHOTOS_01.md`). 3 maillots déjà encadrés (noir, ~50×70) ; armoire blanche PAX, meuble bois sur mesure, miroir, 8 casquettes, sol clair.
- 2026-12-07 (4) : lancement de l'application web ROOM DESIGN STUDIO (`/room-design-studio`).
- 2026-12-07 (5) : room tour reçu (basse résolution). Correction : **plus de 3 maillots encadrés** (≥6–8) + maillots sur cintre ; lit bas contre mur gris avec étagère ; banquette bleu-jaune ; commode sous la fenêtre. Voir `ANALYSE_ROOM_TOUR_01.md`. Question ouverte : quel mur fait 243×200 et combien de cadres déjà posés.
- 2026-12-07 (6) : décisions murs maillots + meubles conservés (voir sections 5b et 6).
- 2026-12-07 (7) : cotes de la pièce reçues ; application transformée en PWA (installable, caméra) pour Cloudflare Pages.
- 2026-12-07 (8) : application v0.2 — plan 2D coté (pièces en L), 3D générée depuis le plan, visite immersive, maison multi-pièces (rattacher une pièce à une maison), logo, page « Créer mon espace », vidéo « Du croquis à la réalité » (MP4 local). Audit : `room-design-studio/docs/AUDIT_V2.md`. Toujours en attente : croquis montrant où se placent 1,49 / 2,75 / 0,89 m, hauteur réelle sous plafond.
- 2026-12-07 (9) : mode sombre / clair (lune / soleil), validé sur téléphone.
- 2026-12-08 : application v0.3 — bibliothèque de mobilier, décoration et objets 3D (fiches avec fiabilité des cotes, ajout par photo, import depuis un lien IKEA avec cotes fabricant et modèle 3D, pose dans le plan et la 3D, filtres, comparaison, export/import). L'analyse IA des photos reste inactive tant que la clé n'est pas ajoutée dans Cloudflare. Idée suivante : un « assistant IKEA » (questionnaire → vrais produits → placés dans la 3D).
- 2026-12-08 (2) : assistant IKEA ajouté (onglet « IKEA » de l'éditeur). Questionnaire, puis vrais produits ikea.com/fr avec cotes lues sur la fiche fabricant. Seuls les meubles qui tiennent dans la pièce (portes, fenêtres, passages) et dans le budget sont proposés. Liste de courses, placement en 3D. Testé sur une chambre de 3,00 × 3,50 m : 6 objets pour 449 €, sans conflit.
- 2026-12-08 (3) : application v0.4, bibliothèque universelle. 11 catégories et 304 sous-catégories (mobilier par pièce, collections personnelles dont maillots de handball, plantes, revêtements, luminaires, électroménager, architecture, extérieur, garage, quotidien). Chaque sous-catégorie a un visuel 3D et un modèle générique aux cotes indicatives signalées. Les portes et fenêtres deviennent de vraies ouvertures ; les revêtements s'appliquent au sol et aux murs. Bibliothèque de 45 matériaux, fiches techniques par type, filtres par pièce et par cotes, liste d'achats. Aucun produit fictif ajouté.
- 2026-12-08 (4) : application v0.5, module Inspirations. Mosaïque d'idées ; import d'images et de liens Pinterest (oEmbed officiel, lien d'origine conservé) ; tableaux personnels ; recherche et filtres dans mes inspirations ; palette mesurée sur chaque image ; éléments repérés reliés à la bibliothèque. « Reproduire cette ambiance » crée une copie 3D du projet aux vraies cotes, sans forcer ce qui ne tient pas. Moodboards exportables en PNG et PDF. Pas encore actifs : la connexion au compte Pinterest (API officielle, application à déclarer) et l'analyse IA (clé à ajouter). La recherche dans tout Pinterest n'est pas ouverte par l'API : on passe par la recherche Pinterest externe.
- 2026-12-12 : application v0.6, module « Outils de mesure ». Mètre virtuel (réalité augmentée sur Android, photo calibrée partout), niveau à bulle, inclinomètre, rapporteur, surfaces et volumes avec quantités, fiches portes et fenêtres, plan de mesure 2D mur par mur, carnet de mesures (CSV), convertisseur. « Envoyer vers mon projet » crée la pièce dans le modèle existant et l'ouvre dans le plan 2D. Chaque valeur garde sa méthode et sa précision (mesuré / capteur / photo calibrée / estimé). Capteurs et RA à valider sur le téléphone de Thomas.
