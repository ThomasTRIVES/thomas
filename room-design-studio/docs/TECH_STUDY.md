# Étude des technologies (sélection selon les capacités réelles)

| Besoin | Choix v0.1 | Coût | Pourquoi / limites |
|---|---|---|---|
| Interface | React 19 + Vite + TypeScript | 0 € | Réactif, build rapide, local. Next.js non retenu : pas de rendu serveur ni de routes utiles en local. |
| 3D / éditeur | Three.js | 0 € | Standard, exports GLB/OBJ/STL officiels. |
| État / annuler | zustand + immer | 0 € | Instantanés immuables à partage structurel : historique peu coûteux. |
| Stockage | IndexedDB (idb-keyval) | 0 € | Local, gros volumes (photos). Pas de synchronisation entre appareils : exporter le `.rds.json`. |
| Export 3D | GLB, OBJ, STL (exporteurs Three) | 0 € | GLB = géométrie + extras (cotes) ; **pas paramétrique**. |
| Export Blender | **GLB importable dans Blender** (v0.1) ; `.blend` natif étudié | 0 € | Un `.blend` s'écrit via Python `bpy` (Blender installé) : un script généré depuis le JSON recréerait la pièce avec collections et matériaux. Faisable en phase 7, nécessite Blender local. |
| PDF coté | prévu : plans SVG → PDF (jsPDF/pdf-lib, ou impression navigateur) | 0 € | Phase 7. |
| Reconstruction depuis photos | prévu phase 4, **local** : Python/FastAPI + OpenCV + COLMAP (photogrammétrie) | 0 € (CPU/GPU local) | Exige beaucoup de photos recouvrantes ; murs blancs unis = peu de points ; **l'échelle n'est connue que via une cote réelle**. Sera présentée avec un indice de confiance, jamais comme exacte. |
| Détection murs/meubles/portes | prévu phase 4 : modèle de vision local (ex. segmentation/profondeur open source) **ou** API Claude vision | local 0 € / API payante au volume | L'API Claude vision (images) est facturée par jetons ; utile pour identifier meubles et ouvertures, pas pour mesurer. À activer seulement avec une clé API fournie par l'utilisateur. |
| Assistant IA qui modifie la scène | prévu phase 6 : API Claude avec *tool use* appelant les mêmes actions que l'UI (ajouter, déplacer, recolorer, composer un mur) | API payante au volume (clé utilisateur) | Aucun abonnement obligatoire : l'application reste utilisable sans. |
| Objets 3D personnels | prévu phase 5 : import .glb (GLTFLoader) mis à l'échelle aux cotes réelles | 0 € | |
| Pinterest | **import manuel de captures** | 0 € | L'API Pinterest n'est pas nécessaire et exige un compte développeur. |

**Aucune technologie ne dépend d'un service externe dans cette version.**
