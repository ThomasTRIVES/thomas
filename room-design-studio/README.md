# ROOM DESIGN STUDIO — v0.2 (plan 2D coté, 3D depuis le plan, visite immersive, maison, vidéo)

Application web locale : on saisit les cotes réelles d'une pièce, on la voit en 3D, on place des meubles et des cadres 50 × 70, on enregistre, on compare des versions, on exporte.
**Aucun serveur, aucun compte, aucun abonnement** : tout tourne dans le navigateur, données dans IndexedDB.

## Lancer
```bash
cd room-design-studio
npm install
npm run dev          # http://127.0.0.1:5173
# ou : npm run build && npm run preview
npm test             # tests unitaires : murs, contour polygonal, migration (vitest)
npm run build && npm run preview &   # puis :
npm run e2e          # bout en bout dans Chromium (WebGL logiciel) : app, plan, maison, création, vidéo
```

## Nouveau en v0.2 (voir `docs/AUDIT_V2.md`)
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
Reconnaissance automatique des murs sur un croquis et reconstruction 3D depuis les photos (demandent une IA externe, voir `docs/AUDIT_V2.md`) · assistant IA qui modifie la scène · 3D de la maison entière, escaliers, terrain · import d'objets .glb personnels · plans techniques et export PDF/DXF coté · export .blend.
