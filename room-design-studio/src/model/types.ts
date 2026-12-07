// ─────────────────────────────────────────────────────────────────────────────
// Format de projet interne ROOM DESIGN STUDIO (schéma versionné).
// Unités : CENTIMÈTRES partout dans le modèle. La scène 3D est en mètres.
// Un projet contient plusieurs pièces et niveaux (prêt pour la future maison) ;
// l'interface v0.1 édite la pièce active.
// ─────────────────────────────────────────────────────────────────────────────
export type WallId = 'N' | 'E' | 'S' | 'W';
export type OpeningKind = 'door' | 'window' | 'radiator' | 'outlet' | 'switch';
export type SpaceKind = 'appartement' | 'maison' | 'autre';

export interface Opening {
  id: string; kind: OpeningKind; wall: WallId;
  u: number;   // cm depuis l'extrémité gauche du mur (vu de l'intérieur) jusqu'au bord gauche
  v: number;   // cm depuis le sol jusqu'au bas
  w: number; h: number;
  measured: boolean; // true = cote relevée par l'utilisateur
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
  custom?: { glbKey: string };           // objet 3D importé (phase 5)
}

export interface FloorSpec { material: string; color: string }
export interface Room {
  id: string; name: string; level: number;
  width: number; length: number; height: number;       // cm
  measured: { width: boolean; length: boolean; height: boolean };
  wallColors: Record<WallId, string>;
  ceilingColor: string; floor: FloorSpec;
  openings: Opening[]; items: Item[];
}

export interface PhotoMeta { id: string; name: string; kind: 'image' | 'video'; angle: string; addedAt: number }
export interface Collection { perso: number; joueurs: number; futurs: number }
export interface VersionSnap { id: string; name: string; createdAt: number; rooms: Room[] }

export interface Project {
  schema: 'room-design-studio.project'; version: 1;
  id: string; name: string; space: SpaceKind;
  createdAt: number; updatedAt: number;
  rooms: Room[]; activeRoomId: string;
  photos: PhotoMeta[]; collection: Collection;
  versions: VersionSnap[]; notes: string; thumb?: string;
}

export const WALLS: WallId[] = ['N', 'E', 'S', 'W'];
export const WALL_LABEL: Record<WallId, string> = {
  N: 'Mur A (haut du plan)', E: 'Mur B (droite)', S: 'Mur C (bas du plan)', W: 'Mur D (gauche)',
};
export const WALL_SHORT: Record<WallId, string> = { N: 'A', E: 'B', S: 'C', W: 'D' };
