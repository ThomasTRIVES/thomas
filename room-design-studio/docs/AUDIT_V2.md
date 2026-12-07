# Audit v2 — ROOM DESIGN STUDIO vers un logiciel professionnel

7 décembre 2026. On part de l'application existante, sans la réécrire : même architecture (Vite + React + TypeScript, Three.js, zustand/immer, IndexedDB), mêmes données (migration v1 → v2 sans perte).

## 1. Ce qui fonctionne (avant cette mission)

- **Projets 100 % locaux.** Sauvegarde automatique (IndexedDB), annuler/rétablir, historique, versions avec comparaison côte à côte, duplication, import/export `.rds.json`.
- **Éditeur 3D.**
  - Orbite, vue de dessus, vue « humain » et vue de face de chaque mur.
  - Déplacement des objets à la souris, rotation, aimantation.
  - Contrôles de cohérence : objet hors de la pièce, chevauchements, passage de porte, hauteur sous plafond.
- **Bibliothèque.** 28 objets paramétriques, cotes et couleurs modifiables.
- **Module maillots.** Capacité réelle d'un mur, grilles possibles, composition automatique, écarts exacts au cm.
- **Exports.** GLB, OBJ, STL, PNG, JPEG.
- **PWA mobile.** Installable, utilisable hors ligne, appareil photo, partage. Déployée sur Cloudflare.
- **Tests.** 8 tests unitaires, 34 contrôles de bout en bout et 8 contrôles PWA.

## 2. Ce qu'il fallait améliorer

| Problème | Conséquence | Traité |
|---|---|---|
| Pièce **rectangulaire** uniquement (4 murs N/E/S/W codés en dur) | Impossible de faire une pièce en L, un pan coupé ou une maison | ✅ Modèle polygonal |
| Pas de **plan 2D** | On ne pouvait ni dessiner ni coter un plan | ✅ Éditeur de plan coté |
| Pas de **visite** à hauteur d'homme | Aucune immersion | ✅ Visite première personne |
| Un projet = une pièce | Pas de maison | ✅ Maison multi-pièces (niveaux, rattachement) |
| Lumière unique | Pas d'ambiance jour/soir/nuit | ✅ Soleil à travers la fenêtre, plafonnier générique la nuit |
| Pas de logo, création de projet minimale | Aspect peu professionnel | ✅ Logo et page « Créer mon espace » |
| Pas de vidéo | — | ✅ Prototype « Du croquis à la réalité » |
| Assistant IA, reconnaissance de croquis et de photos | Annoncés sans être faits | ⛔ Toujours affichés comme **non disponibles** (aucune simulation) |

## 3. Technologies ajoutées ou à ajouter

| Besoin | Technologie | Statut |
|---|---|---|
| Plan 2D | SVG natif (unités en cm), calcul géométrique maison | ✅ |
| Import PDF | `pdfjs-dist` (chargé seulement si besoin) | ✅ |
| Vidéo MP4 | WebCodecs (H.264 encodé par le navigateur) + `mp4-muxer` ; repli MediaRecorder | ✅ |
| Musique libre de droits | Synthèse WebAudio générée dans l'application | ✅ |
| VR | WebXR (bouton affiché **seulement** si un casque est détecté) | ✅ |
| Export PDF coté / DXF | `jsPDF` ou SVG → PDF ; DXF écrit à la main (format texte) | prévu |
| Rendu photoréaliste | Path-tracing (`three-gpu-pathtracer`) en option, hors temps réel | prévu |
| Reconnaissance de croquis | Modèle de vision (voir §3 bis) | non commencé |
| Photos → 3D | Photogrammétrie ou LiDAR (voir §3 bis) | non commencé |

### 3 bis. IA externes : coûts, limites, alternatives locales

Les prix cités sont des **ordres de grandeur à vérifier** avant tout engagement ; aucun service payant n'est branché aujourd'hui.

- **Lecture d'un croquis ou d'un plan → murs et cotes**
  - *Option API :* un modèle de vision multimodal (Claude, GPT-4o, Gemini) qui renvoie un JSON (murs, cotes lues, ouvertures) avec un **niveau de confiance**. Coût : environ quelques centimes par image. Il faut une clé API, donc un petit serveur (par exemple un Cloudflare Worker) pour ne pas exposer la clé.
  - *Limites :* les cotes manuscrites peuvent être mal lues, et les échelles ne sont jamais certaines. Il faut une étape de validation : rien n'est marqué « mesuré » sans ton accord.
  - *Alternative locale :* vectorisation classique dans le navigateur (OpenCV.js : détection de segments). Gratuite, mais elle ne lit pas les chiffres. C'est l'outil actuel « étalonner puis décalquer », sans IA.
- **Photos d'une pièce → 3D**
  - *Option appareil :* LiDAR iPhone Pro via l'API RoomPlan d'Apple, gratuite mais réservée à une app iOS native. Export USDZ, importable ensuite.
  - *Option service :* photogrammétrie ou Gaussian splatting (Polycam, Luma, etc.). Abonnement ou paiement à l'usage ; il donne un maillage, pas des murs « propres ».
  - *Option locale :* estimation de profondeur (Depth Anything en WebGPU). Utile pour placer des repères, mais **pas assez fiable pour des cotes**.
- **Assistant architecte qui modifie la scène**
  - *Option API :* un LLM avec appel d'outils (déplacer, remplacer, ajouter, dans la limite des cotes réelles). Coût : environ quelques centimes par demande.
  - *Point clé :* il agirait uniquement via les fonctions existantes (`patchItem`, `addFromCatalog`, `validateRoom`), donc il serait impossible de proposer un meuble qui ne rentre pas.
- **Vidéo IA générative** : volontairement **non utilisée**. La vidéo est filmée dans le vrai modèle, comme tu l'as demandé.

## 4. Difficultés techniques rencontrées

- **Passer du rectangle au polygone sans casser l'existant.**
  - Un mur est identifié par son sommet de départ. Les projets v1 gardent N/E/S/W.
  - Retourner le contour (dessiné dans le sens inverse) réindexe les murs et retourne la position des ouvertures et des cadres.
  - Toutes ces opérations sont testées (`tests/plan.test.ts`).
- **Murs en 3D.** Extrusion avec trous pour les ouvertures, et prolongement aux angles convexes pour ne laisser ni jour ni recouvrement.
- **Garder la vue immobile quand le plan se renormalise.** Le contour est recalé à l'origine ; l'éditeur compense cette translation.
- **Collisions en visite.** Test de la position dans le polygone, à 22 cm des murs et hors des meubles. Le déplacement est découpé en sous-pas de 6 cm, pour garder une vitesse réelle même à faible fréquence d'image, sans traverser d'obstacle.
- **Vidéo sans bloquer l'éditeur.**
  - Rendu sur un moteur séparé, à partir d'un instantané de la pièce.
  - Encodage image par image : la durée est exacte, même si le rendu est lent.
  - L'application reprend la main entre deux images.
- **Tests sans carte graphique.** Le rendu WebGL logiciel est lent, donc les tests attendent des états (positions, nombre de murs, cotes) plutôt que des temps fixes.

## 5. Plan priorisé

| # | Étape | État |
|---|---|---|
| 1 | Éditeur de plan 2D coté (dessin, rectangle, longueurs, angles, ouvertures, grille, aimantation, zoom, fond de plan étalonné) | ✅ fait, testé |
| 2 | 3D générée depuis le plan, synchronisation 2D ↔ 3D (mode Plan + 3D) | ✅ fait, testé |
| 3 | Visite immersive (ZQSD, souris, joystick mobile, collisions, visite auto, jour/soir/nuit, VR si dispo) | ✅ fait, testé |
| 4 | Import croquis/plan/PDF (manuel, étalonné) | ✅ ; reconnaissance IA ⛔ (nécessite API, §3 bis) |
| 4 bis | Maison multi-pièces (niveaux, rattachement, placement aimanté) | ✅ fait, testé |
| 4 ter | Vidéo « Du croquis à la réalité » (prototype) | ✅ prototype fonctionnel |
| 5 | Assistant IA qui modifie la scène et justifie ses choix | à faire (décision API à prendre) |
| 6 | Maison : 3D de tous les niveaux ensemble, escaliers, terrain, garage, terrasse | à faire |
| 7 | Plans techniques (élévations, coupes), export PDF/DXF avec mention « plan conceptuel, non réglementaire » ; meubles sur mesure (dressing 240×60×230 à compartiments) ; avant/après à volet | à faire |
