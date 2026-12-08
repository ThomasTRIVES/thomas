// ─────────────────────────────────────────────────────────────────────────────
// Format de projet interne ROOM DESIGN STUDIO (schéma versionné).
// Unités : CENTIMÈTRES partout dans le modèle. La scène 3D est en mètres.
// Un projet contient plusieurs pièces et niveaux (prêt pour la future maison) ;
// l'interface v0.1 édite la pièce active.
// ─────────────────────────────────────────────────────────────────────────────
/** Identifiant de mur = identifiant de son sommet de départ dans `outline`. */
export type WallId = string;
export interface Vertex { id: string; x: number; z: number }
export type OpeningKind = 'door' | 'window' | 'radiator' | 'outlet' | 'switch';
export type SpaceKind = 'appartement' | 'maison' | 'autre';

export interface Opening {
  id: string; kind: OpeningKind; wall: WallId;
  u: number;   // cm depuis l'extrémité gauche du mur (vu de l'intérieur) jusqu'au bord gauche
  v: number;   // cm depuis le sol jusqu'au bas
  w: number; h: number;
  measured: boolean; // true = cote relevée par l'utilisateur
  libId?: string; name?: string; // porte / fenêtre issue de la bibliothèque
}

export interface JerseyMeta { kind: 'perso' | 'joueur' | 'futur'; index: number; photo?: string }
export interface LightMeta { on: boolean; level: number; color: string }
export interface Item {
  id: string; type: string; name: string;
  w: number; d: number; h: number;       // cm (pour un cadre : zone visible)
  x: number; y: number; z: number;       // centre au sol, y = élévation du bas (cm)
  rotY: number;                          // degrés
  color: string; color2?: string; finish?: string;
  mount?: { wall: WallId; u: number; v: number }; // objet mural : u = centre le long du mur, v = hauteur du centre
  hidden?: boolean; locked?: boolean;
  moulding?: number;                     // cadres : épaisseur de baguette (cm)
  jersey?: JerseyMeta;
  light?: LightMeta;
  custom?: { glbKey: string; format?: 'glb' | 'gltf' | 'obj' }; // modèle 3D importé (mis à l'échelle des cotes)
  libId?: string;                        // objet issu de la bibliothèque personnelle
  dimsUnknown?: boolean;                 // cotes inconnues : volume indicatif affiché en transparence
  finishMat?: string;                    // matériau libre (texte) repris de la fiche
  repr?: 'simple';                       // niveau 1 : volume simple aux cotes (léger)
}

export interface FloorSpec { material: string; color: string; libId?: string; label?: string }
export interface Room {
  id: string; name: string; level: number;
  width: number; length: number; height: number;       // cm — width/length = emprise (boîte englobante) du contour
  measured: { width: boolean; length: boolean; height: boolean };
  /** Contour intérieur de la pièce (cm), sens tel que la normale intérieure de chaque mur = (-dz, dx). */
  outline: Vertex[];
  wallThickness: number;                                 // cm
  measuredWalls?: Record<WallId, boolean>;               // longueur de mur relevée par l'utilisateur
  wallColors: Record<WallId, string>;
  /** Revêtement mural par mur ('*' = tous) : texture de WALL_FINISHES. */
  wallFinish?: Record<WallId, string>;
  underlay?: Underlay;
  /** Position de la pièce dans le plan de la maison (cm) — coin (0,0) de son contour. */
  pos?: { x: number; z: number };
  ceilingColor: string; floor: FloorSpec;
  openings: Opening[]; items: Item[];
}

/** Fond de plan (croquis, plan scanné, PDF) calé à l'échelle. */
export interface Underlay { blobId: string; name: string; x: number; z: number; cmPerPx: number; widthPx: number; heightPx: number; opacity: number; calibrated: boolean }

export interface PhotoMeta { id: string; name: string; kind: 'image' | 'video'; angle: string; addedAt: number }
export interface Collection { perso: number; joueurs: number; futurs: number }
export interface VersionSnap { id: string; name: string; createdAt: number; rooms: Room[] }

export interface Project {
  schema: 'room-design-studio.project'; version: 2;
  id: string; name: string; space: SpaceKind;
  createdAt: number; updatedAt: number;
  rooms: Room[]; activeRoomId: string;
  photos: PhotoMeta[]; collection: Collection;
  versions: VersionSnap[]; notes: string; thumb?: string;
}

export const DEFAULT_WALL_COLOR = '#f1ede4';
