# État d'avancement (v0.4) — 8 déc. 2026

Légende : ✅ implémenté et testé · 🟡 partiel · ⛔ non commencé (jamais simulé)

| Phase | Fonction | État | Preuve |
|---|---|---|---|
| 1 | Design (palette beige/blanc/noir, typographie système), tableau de bord, projets (renommer, dupliquer, supprimer, reprendre), inspirations | ✅ | e2e + `docs/screens/01,10` |
| 2 | Import photos/vidéos (multi, glisser-déposer, angle, remplacer, supprimer), guide de prise de vue | ✅ | e2e (import 2 photos, angle, suppression) |
| 2 | Pièce manuelle : L × l × h, mesuré/estimé, portes, fenêtres, radiateurs, prises | ✅ | e2e |
| 3 | Éditeur 3D : orbite 360°, zoom, dessus, humain, chaque mur, drag à la souris, rotation, dimensions en cm, couleurs, sol, lumières | ✅ | e2e (drag, R, dimensions) |
| 3 | Contrôles de cohérence (hors pièce, chevauchements, porte, plafond) | ✅ | e2e + 8 tests unitaires |
| 4 | Reconstruction auto depuis photos / détection IA | ⛔ | écran « pas encore disponible » (assumé) |
| 5 | Bibliothèque : 28 objets paramétriques, 15 catégories, recherche/filtre, cotes et couleurs | ✅ | e2e |
| 5 | Import d'objets .glb / .gltf / .obj personnels | ✅ v0.3 | `tests/library-e2e.mjs` |
| 5 | Module maillots : capacité, grilles, perso/joueurs, futurs, photo par maillot, composition automatique sur un mur | ✅ | e2e (8 cadres, écart 6,00 cm exact, marge centrée) |
| 6 | Assistant IA | ⛔ | écran « pas encore disponible » |
| 7 | Sauvegarde auto, annuler/rétablir, historique, versions, comparaison côte à côte | ✅ | e2e |
| 7 | Exports GLB, OBJ, STL, PNG, JPEG, `.rds.json` (+ import) | ✅ | e2e (GLB : en-tête glTF, 91 nœuds, extras de cotes) |
| 7 | Export PDF coté, .blend natif | ⛔ | étudié dans `TECH_STUDY.md` |

## v0.2
| Fonction | État | Preuve |
|---|---|---|
| Contour polygonal (L, pans coupés), migration v1 → v2 sans perte | ✅ | 10 tests unitaires `tests/plan.test.ts` |
| Plan 2D coté : dessin au clavier, rectangle, longueurs/angles, glisser murs, angles, ouvertures et meubles, cotes mesurées/estimées, surface et périmètre | ✅ | `tests/plan-e2e.mjs` |
| Fond de plan image/PDF, étalonnage en 2 points | ✅ | `tests/plan-e2e.mjs` (400,0 cm exact) |
| 3D générée depuis le plan, mode Plan + 3D | ✅ | `tests/plan-e2e.mjs` (6 murs) |
| Visite immersive : clavier, souris, joystick, collisions, visite auto, jour/soir/nuit, VR si détectée | ✅ | `tests/plan-e2e.mjs` + test mobile |
| Maison : pièces par niveau, rattachement, placement aimanté | ✅ | `tests/house-e2e.mjs` |
| Créer mon espace (4 points de départ) + logo | ✅ | `tests/create-e2e.mjs` |
| Vidéo « Du croquis à la réalité » (MP4 local, 3 formats, 4 durées) | ✅ prototype | `tests/video-e2e.mjs` |
| Reconnaissance IA des croquis et des photos, assistant IA | ⛔ | affiché « non disponible » |

## v0.3 — Bibliothèque d'objets
| Fonction | État | Preuve |
|---|---|---|
| Catégories et sous-catégories, catégories personnelles | ✅ | `tests/library-e2e.mjs` |
| Fiche technique modifiable, fiabilité des cotes, « Dimensions à renseigner » | ✅ | `tests/library-e2e.mjs` |
| Ajout depuis photos (plusieurs, appareil photo), couleur dominante locale | ✅ | `tests/library-e2e.mjs` |
| Analyse IA des photos | 🟡 | code prêt ; active seulement avec le secret `ANTHROPIC_API_KEY` dans Cloudflare, sinon affiché « non configurée » |
| Import depuis un lien (JSON-LD, Open Graph, texte ; cotes du colis écartées ; modèle 3D du site) | ✅ IKEA | `tests/library.test.ts` (page IKEA réelle) + e2e réseau réel |
| Sites qui bloquent (Leroy Merlin, Maisons du Monde, La Redoute : 403 ; Amazon : page vide) | 🟡 | échec annoncé, saisie manuelle proposée, lien conservé |
| 3D générique proportionnelle, import GLB/GLTF/OBJ mis aux cotes | ✅ | e2e (modèle IKEA 105 × 75 × 50 cm) |
| Pose dans l'éditeur : clic, glisser-déposer plan et 3D, accroche murale, changer de pièce, même fiche dans plusieurs pièces | ✅ | e2e |
| Recherche, filtres, favoris, utilisés, comparaison | ✅ | e2e |
| Export / import JSON avec photos et modèles (autre appareil) | ✅ | e2e (2ᵉ navigateur) |
| Assistant IKEA : questionnaire, vrais produits ikea.com/fr, cotes fabricant (tableau « Dimensions »), placement qui tient (portes, fenêtres, dégagements, meubles existants), budget, alternatives, CSV, pose 3D + bibliothèque | ✅ | `tests/ikea.test.ts` (18 tests) + `tests/ikea-e2e.mjs` (réseau réel) |
| Service worker : `/api/` jamais mis en cache (pas de prix périmé) | ✅ | `public/sw.js` (rds-v6) |

## v0.4 — Bibliothèque universelle
| Fonction | État | Preuve |
|---|---|---|
| 11 catégories principales, 304 sous-catégories (mobilier par pièce, déco, collections personnelles, plantes, tapis/textiles/revêtements, luminaires, électroménager et multimédia, portes/fenêtres/architecture, extérieur, garage, objets du quotidien) — données dans `src/model/taxonomy.ts`, identifiants v0.3 conservés | ✅ | `tests/universal.test.ts` + `tests/universal-e2e.mjs` |
| Visuel de chaque sous-catégorie et de chaque objet sans photo : vignette 3D générée localement (forme réelle de la scène) | ✅ | e2e (vignettes rendues) |
| Modèle générique par sous-catégorie, signalé « Modèle générique » et cotes « Indicatif » ; « Créer ma fiche » pré-remplit en cotes « estimées » | ✅ | e2e |
| ≈ 110 nouvelles formes 3D légères ; chacune reste dans le volume de sa fiche | ✅ | `tests/universal.test.ts` (304 sous-catégories construites et mesurées) |
| Trois niveaux de représentation : volume simple / forme détaillée / modèle fidèle importé (badge sur chaque carte, choix dans la fiche) | ✅ | unit + e2e |
| Fiches techniques par type (éclairage W, K, source, orientation ; plante : pot ; literie ; appareil ; écran ; revêtement ; ouverture : allège ; collection…) — la teinte de la lumière 3D suit la température K | ✅ | e2e (2700 K) |
| Portes et fenêtres de la bibliothèque → vraies ouvertures dans un mur, refusées si elles ne tiennent pas | ✅ | e2e (baie de 9 m refusée) |
| Revêtements de sol et muraux appliqués aux surfaces (parquet, carrelage, béton ciré, vinyle, moquette, tomettes ; papier peint, lambris, panneaux, acoustique, brique, pierre, parement, carrelage mural) | ✅ | e2e |
| Bibliothèque de matériaux (45 + matériaux personnels) appliquée aux objets, au sol et aux murs | ✅ | e2e |
| Recherche par pièce, filtres min / max (L, P, H, diamètre), recherche dans la fiche technique, « Récemment utilisés », liste d'achats avec total et CSV, renommer / supprimer une catégorie | ✅ | e2e |

## v0.6 — Outils de mesure
| Fonction | État | Preuve |
|---|---|---|
| Onglet et 9 outils (cartes), gros boutons, pas de débordement sur iPhone | ✅ | `tests/measure-e2e.mjs` |
| Convertisseur (longueurs, surfaces, volumes, angles / % de pente, pieds + pouces), garde-fou m → cm | ✅ | unit + e2e |
| Surfaces et volumes (formes, pièce rectangulaire ou plan, ouvertures déduites) ; peinture, papier peint, sol | ✅ | unit + e2e (chambre 4,20 × 3,50 × 2,50) |
| Fiches portes et fenêtres (cotes, appui, tableau, mur, position, sens, photo) | ✅ | e2e |
| Plan de mesure 2D : murs + angles, mur calculé par fermeture, écart réparti ≤ 10 cm ou refusé, murs croisés détectés | ✅ | unit + e2e (pièce en L) |
| Carnet : classement projet / bâtiment / étage / pièce / type, édition, suppression, CSV (Excel FR) et JSON, persistance | ✅ | unit + e2e |
| Envoyer vers mon projet : nouvelle pièce du modèle existant (nouveau projet ou ajout à un projet existant intact), ouverte dans le plan 2D, cotes « mesurées » seulement si mètre/laser | ✅ | unit + e2e |
| Niveau, inclinomètre, rapporteur (accéléromètre, conventions Android et iOS, calibration zéro / retournement), absence de capteur expliquée | ✅ logique et interface | e2e avec capteurs **simulés** ; à valider sur un vrai téléphone |
| Mètre par photo calibrée (rectangle → homographie, ou cote connue), loupe, tolérance par mesure | ✅ | unit (perspective) + e2e (A4 → 70 cm) |
| Mètre en réalité augmentée (WebXR hit-test, Android/Chrome) | ⚙️ code prêt, **non testé sur appareil** (pas de navigateur RA ici) ; désactivé avec explication ailleurs | e2e (état indisponible) |
| RA / LiDAR sur iPhone depuis le web | ❌ impossible : Safari ne propose pas WebXR et ne donne pas accès au LiDAR ni à l'app Mesure | — |

## v0.5 — Inspirations (Pinterest & idées)
| Fonction | État | Preuve |
|---|---|---|
| Mosaïque à hauteurs variables, chargement progressif, aperçu plein écran, favoris, 2 colonnes sur téléphone | ✅ | `tests/inspiration-e2e.mjs` |
| Import d'images (plusieurs, glisser-déposer, coller) ; palette dominante **mesurée** sur les pixels (k-moyennes) ; anciennes inspirations reprises (palette recalculée) | ✅ | unit + e2e |
| Lien Pinterest → oEmbed officiel (`/api/pin`) : image, titre, auteur, lien d'origine ; lien court pin.it suivi ; profil ou tableau refusé avec message | ✅ | e2e (vraie épingle) |
| Partage vers l'app (cible de partage PWA, Android) ; bouton « Coller » | ✅ | e2e (`?share_text=`) |
| Recherche dans mes inspirations + filtres (pièce, style, couleur, matériau, mobilier, budget, surface) ; « Chercher sur Pinterest » externe | ✅ | unit + e2e |
| Tableaux illimités, plusieurs tableaux par image, déplacer, notes, étiquettes, réorganisation libre | ✅ | unit + e2e |
| Éléments repérés ↔ bibliothèque (mes objets d'abord, sinon modèle générique) ; ajout à la bibliothèque avec image et lien ; ajout à un projet (photo de référence) | ✅ | unit + e2e |
| « Reproduire cette ambiance » : copie du projet, vraies cotes, palette mesurée, sol si identifié, objets posés seulement s'ils tiennent (refus expliqués), original intact | ✅ | unit + e2e (pièce 400 × 350) |
| Moodboards (inspirations, photos, meubles, matériaux, couleurs, notes) ; export PNG et PDF générés localement | ✅ | unit (PDF) + e2e (fichiers vérifiés) |
| Analyse IA des inspirations (reconnu / supposé) | ⚙️ prête, inactive sans `ANTHROPIC_API_KEY` (annoncé dans l'interface) | e2e (état « non configurée ») |
| Compte Pinterest via l'API officielle v5 (OAuth, tableaux, épingles, recherche dans mes épingles) | ⚙️ code prêt, inactif sans `PINTEREST_APP_ID` / `PINTEREST_APP_SECRET` ; jamais testé contre un vrai compte | e2e (état « non configurée ») |
| Recherche dans **tout** Pinterest par API | ❌ non disponible : point d'accès « partner search » en bêta, réservé à certaines applications. Remplacé par la recherche externe + coller un lien. | — |

## Limites connues
- Vignettes 3D et formes « détaillées » : volumes proportionnels, pas des reproductions des produits. Le niveau « fidèle » exige un modèle 3D importé (fichier du fabricant ou du site).
- Fenêtres de toit / Velux : posées sous le plafond comme objet ; le toit et les rampants ne sont pas modélisés.
- Escaliers, piscines, abris… sont des objets aux cotes ; la maison sur plusieurs niveaux reliés par l'escalier n'est pas encore construite en 3D.
- Assistant IKEA : catalogue IKEA France uniquement ; prix et disponibilité à vérifier au moment de l'achat ; le sens avant / arrière d'un modèle 3D IKEA n'est pas garanti ; des produits sans tableau de cotes (beaucoup de suspensions, certains miroirs) sont écartés plutôt qu'estimés.
- Bibliothèque : une forme générique n'est pas une reproduction du produit ; seule l'importation d'un vrai modèle 3D donne la forme exacte.
- Plafond plat uniquement (pas encore de mansarde ou de plafond incliné). La 3D affiche une seule pièce à la fois (pas encore la maison entière).
- Vidéo : rendu « maquette » temps réel (pas de ray-tracing). Musique en AAC si le navigateur sait l'encoder, sinon Opus.
- Le rendu est « maquette » (pas de ray-tracing) ; les maillots affichent un gabarit tant qu'aucune photo n'est ajoutée.
- Les exports GLB/OBJ ne sont pas paramétriques : le projet modifiable est le `.rds.json`.
- Testé avec Chromium (WebGL logiciel). Le rendu des ombres peut différer sur d'autres GPU.

## PWA / mobile (ajout)
✅ Manifest + icônes, service worker (hors-ligne), installable · ✅ boutons « Prendre une photo » / « Filmer la pièce » (appareil photo) · ✅ mise en page mobile (viewport en haut, panneaux en dessous, inspecteur en feuille du bas) · ✅ partage du projet via la feuille de partage du téléphone · ⛔ synchronisation cloud automatique.
