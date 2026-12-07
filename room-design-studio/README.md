# ROOM DESIGN STUDIO — v0.1 (phases 1 à 3 + début des phases 5 et 7)

Application web locale : on saisit les cotes réelles d'une pièce, on la voit en 3D, on place des meubles et des cadres 50 × 70, on enregistre, on compare des versions, on exporte.
**Aucun serveur, aucun compte, aucun abonnement** : tout tourne dans le navigateur, données dans IndexedDB.

## Lancer
```bash
cd room-design-studio
npm install
npm run dev          # http://127.0.0.1:5173
# ou : npm run build && npm run preview
npm test             # tests unitaires du calcul de mur (vitest)
npm run build && npm run e2e   # test bout en bout dans Chromium (WebGL logiciel)
```

## Ce qui fonctionne réellement (testé, voir `docs/STATUS.md`)
Tableau de bord · projets sauvegardés/renommés/dupliqués/supprimés · import de photos et vidéos (glisser-déposer, plusieurs à la fois, classement par angle, remplacement, suppression, guide) · pièce manuelle avec cotes « mesuré / estimé » · portes, fenêtres, radiateurs, prises · éditeur 3D (orbite, dessus, vue humaine, vue de chaque mur, murs en coupe) · 28 objets paramétriques aux cotes réelles modifiables en cm · déplacement/rotation à la souris et au clavier · contrôles de cohérence (hors pièce, chevauchement, porte, plafond) · module maillots (capacité d'un mur, grilles, perso/joueurs, emplacements futurs, photo par maillot) · versions + comparaison côte à côte · annuler/rétablir + historique · sauvegarde automatique · exports GLB, OBJ, STL, PNG, JPEG, projet `.rds.json` (+ import).

## Ce qui n'existe PAS encore (non simulé)
Reconstruction 3D automatique depuis les photos (phase 4) · assistant IA qui modifie la scène (phase 6) · import d'objets .glb personnels (phase 5) · export PDF coté (phase 7) · export .blend (étudié, phase 7) · éditeur multi-pièces/étages (le format est prêt).
