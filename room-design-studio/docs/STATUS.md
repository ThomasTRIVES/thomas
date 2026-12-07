# État d'avancement (v0.1) — 7 déc. 2026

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
| 5 | Import d'objets .glb personnels | ⛔ | — |
| 5 | Module maillots : capacité, grilles, perso/joueurs, futurs, photo par maillot, composition automatique sur un mur | ✅ | e2e (8 cadres, écart 6,00 cm exact, marge centrée) |
| 6 | Assistant IA | ⛔ | écran « pas encore disponible » |
| 7 | Sauvegarde auto, annuler/rétablir, historique, versions, comparaison côte à côte | ✅ | e2e |
| 7 | Exports GLB, OBJ, STL, PNG, JPEG, `.rds.json` (+ import) | ✅ | e2e (GLB : en-tête glTF, 91 nœuds, extras de cotes) |
| 7 | Export PDF coté, .blend natif | ⛔ | étudié dans `TECH_STUDY.md` |

## Limites connues
- Pièce rectangulaire uniquement (pas de pièce en L, de plafond incliné/mansarde).
- Le rendu est « maquette » (pas de ray-tracing) ; les maillots affichent un gabarit tant qu'aucune photo n'est ajoutée.
- Les exports GLB/OBJ ne sont pas paramétriques : le projet modifiable est le `.rds.json`.
- Testé avec Chromium (WebGL logiciel). Le rendu des ombres peut différer sur d'autres GPU.

## PWA / mobile (ajout)
✅ Manifest + icônes, service worker (hors-ligne), installable · ✅ boutons « Prendre une photo » / « Filmer la pièce » (appareil photo) · ✅ mise en page mobile (viewport en haut, panneaux en dessous, inspecteur en feuille du bas) · ✅ partage du projet via la feuille de partage du téléphone · ⛔ synchronisation cloud automatique.
