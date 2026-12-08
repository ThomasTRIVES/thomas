# ROOM DESIGN STUDIO — v0.3 (bibliothèque d'objets, assistant IKEA, plan 2D coté, 3D, visite immersive, maison, vidéo)

Application web locale : on saisit les cotes réelles d'une pièce, on la voit en 3D, on place des meubles et des cadres 50 × 70, on enregistre, on compare des versions, on exporte.
**Aucun compte, aucun abonnement** : tout tourne dans le navigateur, données dans IndexedDB. Seul l'import depuis un lien (et l'analyse IA facultative des photos) passe par la petite API `/api` du Worker Cloudflare, car un navigateur ne peut pas lire directement une page IKEA ou Amazon.

## Lancer
```bash
cd room-design-studio
npm install
npm run dev          # http://127.0.0.1:5173
# ou : npm run build && npm run preview
npm test             # tests unitaires : murs, contour polygonal, migration (vitest)
npm run build && npm run preview &   # puis :
npm run e2e          # bout en bout dans Chromium (WebGL logiciel) : app, plan, maison, création, vidéo, thème, bibliothèque, assistant IKEA (réseau réel : catalogue et fiches IKEA)
```

## Nouveau en v0.3 : bibliothèque de mobilier, décoration et objets 3D
- **Catégories** Mobilier, Décoration, Plantes, Textiles, Équipements, Extérieur et leurs sous-catégories, plus tes propres catégories.
- **Fiche technique** complète et modifiable : photos, marque, prix, lien original (toujours conservé), cotes, poids, matériau, couleur, style, notes, statut (possédé, à acheter, inspiration, repéré, utilisé), listes perso, favori. La **fiabilité des cotes** est affichée : fabricant vérifiées, saisies manuellement, estimées, inconnues (« Dimensions à renseigner »).
- **Ajouter depuis une photo** (plusieurs photos, appareil photo) : la couleur dominante est calculée sur l'appareil. L'analyse IA (type, catégorie, matériau, style, marque lisible) n'est active que si une clé est configurée dans Cloudflare. **Elle ne devine jamais de cotes.**
- **Importer depuis un lien** : données structurées de la page (JSON-LD, Open Graph), puis le texte. Les cotes du colis sont écartées. Le modèle 3D publié par le site (IKEA) est importé si disponible. Si un site bloque (Leroy Merlin, Maisons du Monde, La Redoute, Amazon…), c'est annoncé et tu passes à la saisie manuelle.
- **3D proportionnelle** aux cotes, présentée comme une forme générique et non comme une reproduction exacte. Tu peux importer ton propre modèle .glb / .gltf / .obj ; il est mis aux cotes de la fiche.
- **Dans l'éditeur** : panneau « Ma bibliothèque », clic ou glisser-déposer dans le plan 2D ou la 3D (un cadre déposé près d'un mur s'y accroche), puis déplacer, tourner sur 360°, redimensionner, dupliquer, supprimer, changer de pièce ou de finition. Un objet sans cotes est posé en volume indicatif translucide et signalé.
- **Recherche et filtres** (catégorie, largeur / profondeur / hauteur max, prix, couleur, matériau, style, marque, favoris, utilisés dans un projet) et **comparaison** côte à côte.
- **Export / import JSON** de la bibliothèque avec photos et modèles 3D, pour passer d'un appareil à l'autre.
- 8 **objets de démonstration** marqués « Démo » : ce ne sont pas des produits du commerce.

## Assistant IKEA (onglet « IKEA » de l'éditeur)
- **Questionnaire** : type de pièce, budget, style, couleurs, meubles voulus (lit et taille, chevets, commode, bureau, chaises…), passage à garder devant les meubles.
- **Vrais produits** du catalogue public ikea.com/fr, avec lien et prix du jour. Les cotes sont lues sur la **fiche du fabricant** : tableau « Dimensions » d'IKEA, puis données structurées. Un produit sans cotes complètes n'est jamais proposé.
- **Seulement ce qui tient** dans la pièce réelle : emprise, hauteur sous plafond, débattement des portes, fenêtres et radiateurs non masqués, passage devant les meubles. Les meubles déjà présents sont conservés et contournés. Chevets à côté du lit, chaise devant le bureau, lampe posée sur un meuble, chaises autour de la table.
- **Dans le budget** : chaque choix est expliqué (couleur, note, enveloppe, taille). Pour chaque besoin, des alternatives vérifiées qui tiennent aussi. Ce qui n'est pas proposé est dit, avec la raison (ne tient pas, hors budget, cotes inconnues).
- **Résultat** : liste de courses (.csv ou presse-papiers) et placement dans la vraie 3D, avec les modèles 3D publiés par IKEA mis aux cotes. Une version « Avant assistant IKEA » est enregistrée d'abord. Les fiches vont dans la bibliothèque (« à acheter », liste « Assistant IKEA »).
- Pas d'image photoréaliste générée : le rendu est ta pièce en 3D, à l'échelle.

## v0.2 (voir `docs/AUDIT_V2.md`)
- **Créer mon espace** : par les cotes, en dessinant le plan, en important un croquis / plan / PDF (étalonné), ou à partir de photos.
- **Plan 2D coté** : dessin mur par mur (longueurs au clavier, aimant 15°), pièces en L et formes libres, cotes automatiques (noir = mesuré, orange ≈ = estimé), glisser murs, angles, ouvertures et meubles, grille et aimantation, zoom et déplacement, fond de plan étalonné en 2 clics. Modes Plan / Plan + 3D / 3D.
- **3D générée depuis le plan**, synchronisée en direct.
- **Visite immersive** : ZQSD/flèches, souris, joystick tactile, collisions, visite automatique, jour/soir/nuit, VR si un casque est détecté.
- **Maison** : plusieurs pièces par niveau, rattachement d'une pièce existante, placement aimanté des pièces.
- **Vidéo « Du croquis à la réalité »** : 15/30/60/90 s, en 16:9, 9:16 ou 1:1, MP4 encodé localement depuis le vrai modèle 3D, musique générée (libre de droits), rendu en arrière-plan.
- **Logo** et icônes de l'application.

## Ce qui fonctionne réellement (testé, voir `docs/STATUS.md`)
Tableau de bord · projets sauvegardés/renommés/dupliqués/supprimés · import de photos et vidéos (glisser-déposer, plusieurs à la fois, classement par angle, remplacement, suppression, guide) · pièce manuelle avec cotes « mesuré / estimé » · portes, fenêtres, radiateurs, prises · éditeur 3D (orbite, dessus, vue humaine, vue de chaque mur, murs en coupe) · 28 objets paramétriques aux cotes réelles modifiables en cm · déplacement/rotation à la souris et au clavier · contrôles de cohérence (hors pièce, chevauchement, porte, plafond) · module maillots (capacité d'un mur, grilles, perso/joueurs, emplacements futurs, photo par maillot) · versions + comparaison côte à côte · annuler/rétablir + historique · sauvegarde automatique · exports GLB, OBJ, STL, PNG, JPEG, projet `.rds.json` (+ import).

## Ce qui n'existe PAS encore (non simulé)
Analyse IA des photos tant que la clé `ANTHROPIC_API_KEY` n'est pas ajoutée dans Cloudflare · import automatique depuis les sites qui bloquent les robots · reconnaissance automatique des murs sur un croquis et reconstruction 3D depuis les photos (demandent une IA externe, voir `docs/AUDIT_V2.md`) · assistant IA conversationnel qui modifie la scène · 3D de la maison entière, escaliers, terrain · plans techniques et export PDF/DXF coté · export .blend.
