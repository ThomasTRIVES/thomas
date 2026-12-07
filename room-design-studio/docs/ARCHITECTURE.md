# Architecture technique

## Principe
**Le projet (JSON) est la source de vérité ; la 3D n'en est qu'une projection.** Un GLB/OBJ est une géométrie figée ; le fichier `.rds.json` contient tout ce qui est modifiable (cotes, ouvertures, objets paramétriques, couleurs, versions, collection). La scène Three.js est reconstruite à chaque modification.

```
src/
  model/      types.ts (schéma), geometry.ts (murs, collisions, capacité), catalog.ts, jerseyLayout.ts, defaults.ts
  store/      store.ts (zustand + immer : projet, annuler/rétablir, historique, autosave), storage.ts (IndexedDB), actions.ts
  three/      engine.ts (caméra, picking, drag), buildRoom.ts (murs percés, ouvertures), furniture.ts (objets paramétriques),
              textures.ts, exporters.ts (GLB/OBJ/STL/JSON)
  ui/         Dashboard, Editor, RoomPanel, LibraryPanel, JerseyPanel, PhotosPanel, VersionsPanel, Inspector
tests/        geometry.test.ts (unitaires), e2e.mjs (Chromium réel)
```

## Modèle de données (`room-design-studio.project`, version 1)
`Project → rooms[] (level, width/length/height en cm, measured{}, wallColors, floor, openings[], items[]) + photos[] + collection + versions[]`
- Unités : **cm** dans le modèle, **mètres** dans la scène/exports.
- Chaque cote porte un indicateur *mesuré / estimé*. Les cotes mesurées priment.
- Objet mural : `mount {wall,u,v}` (position dans le repère du mur) ; objet au sol : `x,z,rotY`.
- Cadre : `w×h` = zone visible ; `moulding` = baguette ; l'emprise réelle (extérieure) est utilisée pour tous les calculs.
- Murs : A (haut du plan), B (droite), C (bas), D (gauche), repère `u` mesuré de gauche à droite en regardant le mur de l'intérieur.

## Extension maison
`rooms[]` + `level` gèrent déjà plusieurs pièces/étages. À ajouter : position/origine de chaque pièce dans le plan de la maison, murs partagés, escaliers, extérieur. Le mur n'est pas un objet unique mais est dérivé de la pièce, ce qui devra évoluer vers un graphe de murs (phase maison).

## Choix délibérés
- **Three.js direct** (sans React Three Fiber) : éditeur à drag, picking et caméras personnalisés ; moins de couches.
- **Rendu à la demande** (pas de boucle continue coûteuse) ; texture et géométrie libérées à chaque reconstruction.
- **Murs en coupe automatique** : les murs entre la caméra et la pièce deviennent transparents.
- `window.__rds` expose le store/moteur pour les tests e2e.
