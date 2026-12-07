import type { Collection, Item, Room, WallId } from './types';
import { gridOptions, blockBottom, type GridParams } from './geometry';
import { uid } from './catalog';

export type Arrangement = 'perso-bas' | 'perso-haut' | 'perso-gauche' | 'melange';
export interface JerseyParams {
  wall: WallId; cols: number; rows: number; gap: number; landscape: boolean;
  innerW: number; innerH: number; moulding: number; depth: number;
  centerV: number; minSide: number; minTop: number; minBottom: number; arrangement: Arrangement;
}
export const defaultJerseyParams = (wall: WallId = 'N'): JerseyParams => ({
  wall, cols: 4, rows: 2, gap: 6, landscape: false, innerW: 50, innerH: 70, moulding: 1.5, depth: 3,
  centerV: 120, minSide: 8, minTop: 15, minBottom: 15, arrangement: 'perso-bas',
});
export function gridParamsFor(room: Room, p: JerseyParams, wallLen: number): GridParams {
  const iw = p.landscape ? p.innerH : p.innerW, ih = p.landscape ? p.innerW : p.innerH;
  return { wallW: wallLen, wallH: room.height, outerW: iw + 2 * p.moulding, outerH: ih + 2 * p.moulding, gap: p.gap, minSide: p.minSide, minTop: p.minTop, minBottom: p.minBottom };
}
export const options = gridOptions;

/** Ordre de remplissage des emplacements (r=0 en haut). */
export function slotOrder(cols: number, rows: number, arr: Arrangement, nPerso: number): number[][] {
  const slots: [number, number][] = [];
  const rowMajorTop = () => { for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) slots.push([r, c]); };
  if (arr === 'perso-haut') rowMajorTop();
  else if (arr === 'perso-bas') { for (let r = rows - 1; r >= 0; r--) for (let c = 0; c < cols; c++) slots.push([r, c]); }
  else if (arr === 'perso-gauche') { for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) slots.push([r, c]); }
  else {
    // mélange : les maillots perso répartis régulièrement
    const all: [number, number][] = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) all.push([r, c]);
    const S = all.length, p = Math.min(nPerso, S), pick = new Set<number>();
    for (let i = 0; i < p; i++) pick.add(Math.min(S - 1, Math.round(((i + 0.5) * S) / p - 0.5)));
    const first = all.filter((_, i) => pick.has(i)), rest = all.filter((_, i) => !pick.has(i));
    return [...first, ...rest];
  }
  return slots;
}

export interface JerseyResult { items: Item[]; slots: number; placedPerso: number; placedJoueurs: number; futurs: number; unplaced: number }
/** Construit les cadres d'un mur. `previous` : ceux déjà présents (leurs photos sont conservées). */
export function buildJerseyWall(room: Room, p: JerseyParams, col: Collection, previous: Item[]): JerseyResult {
  const wallLen = p.wall === 'N' || p.wall === 'S' ? room.width : room.length;
  const gp = gridParamsFor(room, p, wallLen);
  const iw = p.landscape ? p.innerH : p.innerW, ih = p.landscape ? p.innerW : p.innerH;
  const ow = gp.outerW, oh = gp.outerH;
  const S = p.cols * p.rows;
  const bw = p.cols * ow + (p.cols - 1) * p.gap, bh = p.rows * oh + (p.rows - 1) * p.gap;
  const bottom = blockBottom(gp, bh, p.centerV);
  const left = (wallLen - bw) / 2;
  const order = slotOrder(p.cols, p.rows, p.arrangement, col.perso);
  const photos = new Map(previous.filter((i) => i.jersey?.photo).map((i) => [`${i.jersey!.kind}-${i.jersey!.index}`, i.jersey!.photo!]));
  const list: Item[] = [];
  let k = 0, np = 0, nj = 0, nf = 0;
  const queue: { kind: 'perso' | 'joueur' | 'futur'; index: number }[] = [];
  for (let i = 1; i <= col.perso; i++) queue.push({ kind: 'perso', index: i });
  for (let i = 1; i <= col.joueurs; i++) queue.push({ kind: 'joueur', index: i });
  for (let i = 1; i <= col.futurs; i++) queue.push({ kind: 'futur', index: i });
  for (const q of queue) {
    if (k >= S) break;
    const [r, c] = order[k++];
    const u = left + c * (ow + p.gap) + ow / 2;
    const v = bottom + (p.rows - 1 - r) * (oh + p.gap) + oh / 2;
    const name = q.kind === 'perso' ? `Maillot perso ${q.index}` : q.kind === 'joueur' ? `Maillot joueur ${q.index}` : `Emplacement futur ${q.index}`;
    list.push({
      id: uid('it'), type: 'jersey-frame', name, w: iw, h: ih, d: p.depth, x: 0, y: 0, z: 0, rotY: 0,
      color: q.kind === 'perso' ? '#c9a97c' : '#1c1c1e', color2: q.kind === 'perso' ? '#dfe6f2' : '#efeae0', moulding: p.moulding,
      mount: { wall: p.wall, u, v }, jersey: { kind: q.kind, index: q.index, photo: photos.get(`${q.kind}-${q.index}`) },
    });
    if (q.kind === 'perso') np++; else if (q.kind === 'joueur') nj++; else nf++;
  }
  return { items: list, slots: S, placedPerso: np, placedJoueurs: nj, futurs: nf, unplaced: Math.max(0, col.perso + col.joueurs - np - nj) };
}
