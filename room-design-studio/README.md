# ROOM DESIGN STUDIO — v0.4 (bibliothèque universelle, assistant IKEA, plan 2D coté, 3D, visite immersive, maison, vidéo)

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
npm run e2e          # bout en bout dans Chromium (WebGL logiciel) : app, plan, maison, création, vidéo, thème, bibliothèque, bibliothèque universelle, assistant IKEA (réseau réel : catalogue et fiches IKEA)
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

## Nouveau en v0.4 : bibliothèque universelle
- **11 catégories, 304 sous-catégories** : mobilier rangé par pièce (salon, salle à manger, chambre, bureau, entrée, salle de bain, cuisine), décoration, **collections personnelles** (maillots de handball, trophées…), plantes, tapis / textiles / revêtements, luminaires, électroménager et multimédia, portes / fenêtres / architecture, extérieur, garage et loisirs, objets du quotidien. La taxonomie est une donnée (`src/model/taxonomy.ts`) ; tu crées, renommes ou supprimes tes propres catégories dans l'application.
- **Un visuel partout** : chaque sous-catégorie et chaque objet sans photo affiche une vignette 3D générée sur l'appareil (la forme réellement posée dans la scène).
- **Modèle générique** par sous-catégorie, clairement marqué « Modèle générique » avec cotes « Indicatif » : à poser pour essayer, ou à transformer en fiche (« Créer ma fiche ») avec les vraies cotes. Aucun faux produit n'est ajouté.
- **Fiche technique selon le type** : éclairage (W, K, source, orientation ; la lumière 3D prend la teinte de la température), plante (diamètre et hauteur du pot), literie, appareil, écran, revêtement, ouverture (allège), objet de collection…
- **Architecture réelle** : une porte ou une fenêtre de la bibliothèque devient une vraie ouverture dans un mur, seulement si elle y tient. Un revêtement s'applique au sol ou aux murs (tous, ou celui sur lequel tu le déposes).
- **Matériaux** : 45 matériaux (bois, métaux, pierres, béton, verre, céramique, tissus, cuir, rotin, bambou, plastiques, peintures) et les tiens, appliqués aux objets et aux surfaces (onglet Pièce).
- **3 niveaux de représentation** affichés sur chaque carte : volume simple (léger), forme détaillée, modèle fidèle (fichier 3D importé).
- **Organisation** : recherche par pièce, filtres min / max (largeur, profondeur, hauteur, diamètre), recherche dans les fiches techniques, objets récemment utilisés, liste d'achats avec total et export CSV.

## Nouveau en v0.6 : Outils de mesure (relevé avec le téléphone)
- **Onglet « Outils de mesure »** : 9 outils en cartes, gros boutons pour le téléphone. Chaque valeur garde sa **méthode** et son **niveau de précision** : *Mesuré* (mètre, laser), *Capteur* (accéléromètre, réalité augmentée), *Photo calibrée*, *Estimé*, *Calculé*. Rien n'est présenté comme exact s'il est estimé.
- **Mètre virtuel** : réalité augmentée **WebXR** quand le navigateur la propose (Android + Chrome) : viseur, points à la suite ou par paires, distance en direct. Sinon **photo calibrée** : caméra en direct ou photo, puis étalonnage sur un **rectangle de taille connue** (A4, A3, carte bancaire, porte déjà mesurée…) qui corrige la perspective (homographie), ou sur une cote connue (estimation). Loupe pour placer les points, tolérance calculée pour chaque mesure, mention « peu fiable » au-delà de 10 %. Deux points sur une photo sans étalonnage ne donnent jamais de distance.
- **Niveau à bulle** (à plat ou sur la tranche), **inclinomètre** (pente de plafond, escalier, surface oblique, aplomb d'un mur, pente en %), **rapporteur** (deux surfaces, deux murs au gyroscope en *estimé*, ou sur photo) : accéléromètre du téléphone, autorisation iPhone gérée, **calibration** « zéro ici » ou par retournement. Sans capteur (ordinateur), l'outil l'explique au lieu d'afficher 0°.
- **Surfaces et volumes** : rectangle, carré, triangle (base × hauteur ou 3 côtés), cercle, polygone ; pièce : sol, plafond, périmètre, murs bruts et nets (portes et fenêtres déduites), volume, en m², cm² et m³. Quantités de peinture (couches, rendement), papier peint (rouleaux, laize, raccord), revêtement de sol (+ chute).
- **Portes et fenêtres** : fiche par ouverture (largeur, hauteur, profondeur du tableau, hauteur d'appui, mur, position depuis le bord gauche, sens d'ouverture, type, photo, commentaire), croquis de la pièce.
- **Plan de mesure 2D** : contour mur par mur (longueur + angle intérieur), modèles rectangle et L. Une longueur laissée vide est **calculée par fermeture** ; sinon l'écart de fermeture est contrôlé : réparti et signalé jusqu'à 10 cm, refusé au-delà.
- **Carnet de mesures** : par projet, bâtiment, étage, pièce et type ; valeur, unité, date, photo, méthode, précision, commentaire ; modifier, supprimer, export **CSV** (Excel français) et JSON. **Relevé rapide** d'une pièce (longueur, largeur, hauteur).
- **Envoyer vers mon projet** : les mesures d'une pièce (ou son plan 2D) deviennent une **pièce du modèle existant**, dans un nouveau projet ou **ajoutée** à un projet existant (sans toucher aux autres pièces), ouverte directement dans le plan 2D ; la 3D suit. Seules les cotes prises au mètre ou au laser sont marquées « mesurées ». Une ouverture qui ne tient pas n'est pas posée, et c'est expliqué.
- **Convertisseur** : mm, cm, m, pouces, pieds (et pieds + pouces), cm², m², pi², cm³, L, m³, degrés, radians, % de pente. Garde-fou : « 4,2 cm ? C'était des mètres → 420 cm ».
- **Limites honnêtes** : un site web ne peut pas intégrer l'app Mesure d'Apple ni lire le LiDAR ; Safari sur iPhone ne propose pas WebXR (photo calibrée à la place). La RA n'a été testée qu'en logique (pas de navigateur RA ici) : à valider sur un Android.

## Nouveau en v0.5 : Inspirations (Pinterest & idées)
- **Onglet « Inspirations »** : grande mosaïque d'images de hauteurs différentes, chargée par paquets, aperçu plein écran (flèches, Échap), favoris. Sur téléphone : 2 colonnes, fiche sous l'image.
- **Ajouter des idées** : importer des images (plusieurs d'un coup, glisser-déposer, Ctrl+V), **coller un lien Pinterest** (pinterest.fr/pin/… ou pin.it/…) : image, titre et auteur via l'intégration officielle « oEmbed » de Pinterest, **lien d'origine conservé**. Lien d'une autre page : image Open Graph. Sur Android, l'app installée apparaît dans « Partager ».
- **Rechercher** : dans **tes** inspirations (titres, notes, étiquettes, tableaux, couleurs, éléments repérés), avec des exemples de recherche. Bouton **« Chercher sur Pinterest »** : ouvre la recherche Pinterest dans un nouvel onglet. Aucun faux résultat n'est affiché.
- **Filtres** : pièce, style, couleur dominante, matériau, type de mobilier, budget indicatif, surface.
- **Tableaux** : 11 tableaux de départ (Ma future chambre, Mon futur salon, Cuisine idéale…) et autant que tu veux. Une image peut être dans plusieurs tableaux ou passer de l'un à l'autre. Notes, étiquettes, réorganisation libre (glisser, ou flèches sur téléphone).
- **Analyse** : les **couleurs dominantes sont mesurées** sur l'image, sur l'appareil. Avec la clé IA configurée, l'analyse identifie style, matériaux, meubles, luminaires, plantes, sol, murs, éclairage et organisation, en distinguant **reconnu** et **supposé**. Sans clé, c'est indiqué, et tu ajoutes toi-même les éléments que tu vois.
- **Bibliothèque** : pour chaque élément repéré, tes objets de la même famille (couleur la plus proche d'abord), sinon le modèle générique. Liens IKEA, « similaires sur Internet » et Pinterest pour chercher ailleurs. « Ajouter à ma bibliothèque » garde l'image source et le lien.
- **Reproduire cette ambiance** : choisis une pièce existante. La couleur des murs vient de la teinte claire mesurée sur l'image. Le sol est changé seulement si l'analyse l'a identifié. Tes objets (ou des modèles génériques signalés) sont posés **seulement s'ils tiennent**, aux vraies cotes, et chaque refus est expliqué. Le résultat est une **copie du projet**, éditable en 2D et en 3D ; l'original n'est pas touché et l'inspiration est jointe en photo de référence. Ce n'est pas une reconstruction exacte de la photo.
- **Moodboards** : réunis inspirations, photos, meubles de la bibliothèque (photo ou vignette 3D, avec cotes), matériaux, couleurs et notes ; déplace et redimensionne à la souris ou au doigt. Export **PNG** et **PDF**, générés sur l'appareil.
- **Compte Pinterest (API officielle v5, OAuth)** : prêt côté serveur (tableaux, épingles, recherche dans **tes** épingles, import), mais **inactif** tant qu'aucune application Pinterest n'est déclarée. L'onglet le dit et donne les étapes. Ton mot de passe Pinterest n'est jamais demandé.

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
Analyse IA des photos tant que la clé `ANTHROPIC_API_KEY` n'est pas ajoutée dans Cloudflare · import automatique depuis les sites qui bloquent les robots · reconnaissance automatique des murs sur un croquis et reconstruction 3D depuis les photos (demandent une IA externe, voir `docs/AUDIT_V2.md`) · assistant IA conversationnel qui modifie la scène · 3D de la maison entière sur plusieurs niveaux reliés, toiture, terrain · plans techniques et export PDF/DXF coté · export .blend.

### Déploiement direct (secours)
Si « Workers Builds » échoue dans Cloudflare, on peut déployer depuis un terminal avec un jeton d'API (modèle « Edit Cloudflare Workers ») :
`cd room-design-studio && npm run build && node scripts/build-direct-worker.mjs && cd .. && npx wrangler deploy -c wrangler.direct.toml`.
Les fichiers de `dist/` sont alors embarqués dans le Worker (≈ 2,5 Mo compressés, limite 3 Mo en offre gratuite) ; `/api/*` fonctionne pareil.
