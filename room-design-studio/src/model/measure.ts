// ─────────────────────────────────────────────────────────────────────────────
// Boîte à outils de mesure et métré : calculs purs (testés), sans interface.
// Unités internes : CENTIMÈTRES (comme le modèle des pièces), degrés pour les angles.
// Règle d'or : une valeur garde toujours sa MÉTHODE et son NIVEAU DE PRÉCISION.
// ─────────────────────────────────────────────────────────────────────────────
import type { Opening, Room } from './types';
import { area, perimeter, roomWalls, wallLetter } from './geometry';
import { newRoom } from './defaults';
import { normalize } from './planOps';
import { uid } from './catalog';

// ─── Types du carnet ───────────────────────────────────────────────────────
/** mesure = relevé avec un vrai outil (mètre, laser) ; capteur = capteur du téléphone (niveau, AR) ;
 *  calibre = photo étalonnée sur une référence ; estime = estimation / valeur supposée ; calcule = déduit d'autres mesures. */
export type Precision = 'mesure' | 'capteur' | 'calibre' | 'estime' | 'calcule';
export type Method = 'metre' | 'laser' | 'niveau' | 'inclinometre' | 'rapporteur' | 'ar' | 'photo-rect' | 'photo-segment' | 'calcul' | 'estimation';
export type MKind = 'longueur' | 'largeur' | 'hauteur' | 'distance' | 'angle' | 'pente' | 'niveau' | 'surface' | 'volume' | 'ouverture';
export type MUnit = 'cm' | 'deg' | 'm2' | 'm3' | '%';

export const PRECISION_LABEL: Record<Precision, string> = { mesure: 'Mesuré', capteur: 'Capteur', calibre: 'Photo calibrée', estime: 'Estimé', calcule: 'Calculé' };
export const PRECISION_HINT: Record<Precision, string> = {
  mesure: 'Relevé avec un mètre ou un télémètre laser : valeur fiable.',
  capteur: 'Capteur du téléphone : fiable à la tolérance indiquée, pas une cote d’architecte.',
  calibre: 'Mesurée sur une photo étalonnée avec un objet de taille connue, dans le même plan.',
  estime: 'Estimation : à vérifier avec un vrai mètre avant de commander ou découper.',
  calcule: 'Calculée à partir d’autres mesures : hérite de leur précision.',
};
export const METHOD_LABEL: Record<Method, string> = {
  metre: 'Mètre ruban', laser: 'Télémètre laser', niveau: 'Niveau (capteur)', inclinometre: 'Inclinomètre (capteur)', rapporteur: 'Rapporteur',
  ar: 'Réalité augmentée', 'photo-rect': 'Photo + rectangle de référence', 'photo-segment': 'Photo + cote de référence', calcul: 'Calcul', estimation: 'Estimation à l’œil',
};
export const METHOD_PRECISION: Record<Method, Precision> = {
  metre: 'mesure', laser: 'mesure', niveau: 'capteur', inclinometre: 'capteur', rapporteur: 'capteur', ar: 'capteur',
  'photo-rect': 'calibre', 'photo-segment': 'estime', calcul: 'calcule', estimation: 'estime',
};
export const KIND_LABEL: Record<MKind, string> = { longueur: 'Longueur', largeur: 'Largeur', hauteur: 'Hauteur sous plafond', distance: 'Distance', angle: 'Angle', pente: 'Pente', niveau: 'Niveau', surface: 'Surface', volume: 'Volume', ouverture: 'Ouverture' };
export const KIND_UNIT: Record<MKind, MUnit> = { longueur: 'cm', largeur: 'cm', hauteur: 'cm', distance: 'cm', angle: 'deg', pente: 'deg', niveau: 'deg', surface: 'm2', volume: 'm3', ouverture: 'cm' };

export type OpeningType = 'porte' | 'porte-fenetre' | 'fenetre' | 'baie' | 'velux' | 'placard' | 'passage';
export const OPENING_TYPES: { v: OpeningType; label: string; door: boolean; sill: number }[] = [
  { v: 'porte', label: 'Porte', door: true, sill: 0 }, { v: 'porte-fenetre', label: 'Porte-fenêtre', door: true, sill: 0 },
  { v: 'fenetre', label: 'Fenêtre', door: false, sill: 100 }, { v: 'baie', label: 'Baie vitrée', door: true, sill: 0 },
  { v: 'velux', label: 'Fenêtre de toit', door: false, sill: 120 }, { v: 'placard', label: 'Porte de placard', door: true, sill: 0 }, { v: 'passage', label: 'Passage (sans porte)', door: true, sill: 0 },
];
export type Swing = 'gauche-poussant' | 'droite-poussant' | 'gauche-tirant' | 'droite-tirant' | 'coulissant' | 'oscillo-battant' | 'fixe' | 'aucun';
export const SWING_LABEL: Record<Swing, string> = {
  'gauche-poussant': 'Gauche poussant', 'droite-poussant': 'Droite poussant', 'gauche-tirant': 'Gauche tirant', 'droite-tirant': 'Droite tirant',
  coulissant: 'Coulissant', 'oscillo-battant': 'Oscillo-battant', fixe: 'Fixe', aucun: 'Sans ouvrant',
};
/** Fiche d'une ouverture. Valeurs en cm ; un champ absent = non relevé (jamais inventé). */
export interface OpeningSheet {
  type: OpeningType; w: number; h: number;
  depth?: number;   // profondeur du tableau
  sill?: number;    // hauteur d'appui (bas de l'ouverture depuis le sol)
  wall?: number;    // index du mur (0 = mur A) dans le relevé de la pièce
  offset?: number;  // distance depuis l'extrémité gauche du mur (vu de l'intérieur) jusqu'au bord gauche
  swing?: Swing;
}
export interface Site { projectId?: string; building: string; floor: string; room: string }
export interface Measure {
  id: string; kind: MKind; label: string;
  value: number; unit: MUnit;
  method: Method; precision: Precision;
  tolerance?: number;          // ± dans l'unité de la valeur (quand on sait l'estimer)
  date: number; note: string; site: Site;
  photoId?: string;            // photo associée (stockée à part)
  opening?: OpeningSheet;
}
/** Plan de mesure 2D : murs saisis dans l'ordre (longueur + angle intérieur au début du mur). */
export interface SurveyWall { len: number | null; angle: number | null; precision: Precision }
export interface SurveyPlan { id: string; name: string; site: Site; height: number | null; heightPrecision: Precision; walls: SurveyWall[]; createdAt: number; updatedAt: number }

export const emptySite = (): Site => ({ building: '', floor: '', room: '' });
export const siteKey = (s: Site) => [s.projectId ?? '', s.building.trim().toLowerCase(), s.floor.trim().toLowerCase(), s.room.trim().toLowerCase()].join('|');
export const siteLabel = (s: Site, projectName?: string) => [projectName, s.building, s.floor, s.room].map((x) => x?.trim()).filter(Boolean).join(' › ') || 'Sans emplacement';
export function newMeasure(p: Partial<Measure> & Pick<Measure, 'kind' | 'value' | 'method'>): Measure {
  return { id: uid('ms'), label: KIND_LABEL[p.kind], unit: KIND_UNIT[p.kind], precision: METHOD_PRECISION[p.method], date: Date.now(), note: '', site: emptySite(), ...p };
}

// ─── Nombres et unités ─────────────────────────────────────────────────────
/** Lit un nombre tapé à la française (« 4,20 », « 1 250 »). null si invalide. */
export function parseNum(s: string): number | null {
  const t = s.replace(/\s| /g, '').replace(',', '.'); if (!t || !/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(t)) return null;
  const v = parseFloat(t); return Number.isFinite(v) ? v : null;
}
const nf = (v: number, d: number) => v.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: d });
/** 420 → « 4,20 m » ; 83 → « 83 cm » ; 8.5 → « 8,5 cm ». */
export function fmtLen(cm: number) { return Math.abs(cm) >= 100 ? (cm / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m' : nf(cm, 1) + ' cm'; }
export const fmtArea = (m2: number) => nf(m2, 2) + ' m²';
export const fmtVol = (m3: number) => nf(m3, 2) + ' m³';
export const fmtDeg = (d: number) => nf(d, 1) + '°';
export function fmtValue(m: Pick<Measure, 'value' | 'unit'>) {
  return m.unit === 'cm' ? fmtLen(m.value) : m.unit === 'deg' ? fmtDeg(m.value) : m.unit === 'm2' ? fmtArea(m.value) : m.unit === 'm3' ? fmtVol(m.value) : nf(m.value, 1) + ' %';
}

export type LenUnit = 'mm' | 'cm' | 'm' | 'in' | 'ft';
export type AreaUnit = 'cm2' | 'm2' | 'ft2';
export type VolUnit = 'cm3' | 'L' | 'm3' | 'ft3';
export type AngleUnit = 'deg' | 'rad' | 'pct';
export const LEN: Record<LenUnit, number> = { mm: 0.1, cm: 1, m: 100, in: 2.54, ft: 30.48 };            // → cm
export const AREA: Record<AreaUnit, number> = { cm2: 1e-4, m2: 1, ft2: 0.09290304 };                     // → m²
export const VOL: Record<VolUnit, number> = { cm3: 1e-6, L: 1e-3, m3: 1, ft3: 0.028316846592 };          // → m³
export const UNIT_LABEL: Record<string, string> = { mm: 'mm', cm: 'cm', m: 'm', in: 'pouces (in)', ft: 'pieds (ft)', cm2: 'cm²', m2: 'm²', ft2: 'pi²', cm3: 'cm³', L: 'litres', m3: 'm³', ft3: 'pi³', deg: 'degrés', rad: 'radians', pct: '% de pente' };
export const convLen = (v: number, from: LenUnit, to: LenUnit) => (v * LEN[from]) / LEN[to];
export const convArea = (v: number, from: AreaUnit, to: AreaUnit) => (v * AREA[from]) / AREA[to];
export const convVol = (v: number, from: VolUnit, to: VolUnit) => (v * VOL[from]) / VOL[to];
/** Angle ↔ pente en % (tan). 90° n'a pas de pente finie : renvoie null. */
export function convAngle(v: number, from: AngleUnit, to: AngleUnit): number | null {
  const deg = from === 'deg' ? v : from === 'rad' ? (v * 180) / Math.PI : (Math.atan(v / 100) * 180) / Math.PI;
  if (to === 'deg') return deg; if (to === 'rad') return (deg * Math.PI) / 180;
  if (Math.abs(Math.abs(deg % 180) - 90) < 1e-9) return null; return Math.tan((deg * Math.PI) / 180) * 100;
}
/** 5' 7.5" → cm, pour les plans anglo-saxons. */
export const feetInches = (ft: number, inch: number) => ft * 30.48 + inch * 2.54;

// ─── Surfaces et volumes (cm en entrée, m² / m³ en sortie) ─────────────────
const M2 = 1e-4, M3 = 1e-6;
export const rectArea = (w: number, l: number) => w * l * M2;
export const triAreaBH = (b: number, h: number) => (b * h) / 2 * M2;
/** Triangle par ses 3 côtés (Héron). null si les côtés ne forment pas un triangle. */
export function triAreaSides(a: number, b: number, c: number) {
  if (a <= 0 || b <= 0 || c <= 0 || a + b <= c || a + c <= b || b + c <= a) return null;
  const s = (a + b + c) / 2; return Math.sqrt(s * (s - a) * (s - b) * (s - c)) * M2;
}
export const circleArea = (diameter: number) => Math.PI * (diameter / 2) ** 2 * M2;
export const circlePerimeter = (diameter: number) => Math.PI * diameter;
export const polygonArea = (pts: { x: number; z: number }[]) => area(pts) * M2;

export interface RoomCalc { floor: number; ceiling: number; perimeter: number; wallsGross: number; openings: number; wallsNet: number; volume: number }
/** Métré d'une pièce : sol = plafond (pièce droite), murs bruts = périmètre × hauteur, nets = bruts − ouvertures. */
export function roomCalc(outline: { x: number; z: number }[], height: number, openings: { w: number; h: number }[] = []): RoomCalc {
  const fl = area(outline) * M2, per = perimeter(outline), gross = per * height * M2, op = openings.reduce((s, o) => s + o.w * o.h, 0) * M2;
  return { floor: fl, ceiling: fl, perimeter: per, wallsGross: gross, openings: op, wallsNet: Math.max(0, gross - op), volume: area(outline) * height * M3 };
}
export const rectOutlinePts = (w: number, l: number) => [{ x: 0, z: 0 }, { x: w, z: 0 }, { x: w, z: l }, { x: 0, z: l }];
/** Litres de peinture = surface × couches ÷ rendement (m²/L, indiqué sur le pot). */
export const paintLiters = (m2: number, coats: number, coverage: number) => (coverage > 0 ? (m2 * coats) / coverage : 0);
/** Rouleaux de papier peint : lés entiers par rouleau (raccord compris) puis lés nécessaires sur le périmètre net. Estimation. */
export function wallpaperRolls(netPerimeterCm: number, heightCm: number, roll = { len: 1005, width: 53 }, repeat = 0) {
  const per = Math.floor(roll.len / (heightCm + repeat)); if (per < 1) return null;
  const strips = Math.ceil(netPerimeterCm / roll.width); return { strips, perRoll: per, rolls: Math.ceil(strips / per) };
}
/** Revêtement de sol : surface + pourcentage de chute (pose droite ≈ 5–10 %, diagonale ≈ 15 %). */
export const withWaste = (m2: number, pct: number) => m2 * (1 + pct / 100);

// ─── Plan de mesure : murs saisis dans l'ordre ─────────────────────────────
export interface TraverseResult {
  pts: { x: number; z: number }[];   // sommets (cm), le dernier mur referme sur le premier
  gap: number;                        // écart de fermeture AVANT ajustement (cm)
  computed: { wall: number; len: number; angle?: number } | null; // mur dont la longueur a été calculée
  adjusted: boolean;                  // l'écart a été réparti sur les murs (compensation)
  assumedAngles: number[];            // murs dont l'angle n'est pas renseigné (90° supposé)
  error?: string;
}
const rot = (d: [number, number], deg: number): [number, number] => { const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); return [d[0] * c - d[1] * s, d[0] * s + d[1] * c]; };
/**
 * Construit le contour à partir des murs (longueur + angle intérieur au début de chaque mur).
 * - Si UN seul mur n'a pas de longueur, il est calculé par fermeture (le contour se referme exactement).
 * - Sinon l'écart de fermeture est mesuré ; s'il est ≤ `tol` (cm), il est réparti au prorata des longueurs (compensation de Bowditch),
 *   et `adjusted` le signale. Au-delà, le contour est rendu tel quel avec une erreur : aucune cote n'est inventée.
 */
export function traverse(walls: SurveyWall[], tol = 10): TraverseResult {
  const n = walls.length, assumed = walls.map((w, i) => (w.angle == null ? i : -1)).filter((i) => i >= 0);
  if (n < 3) return { pts: [], gap: 0, computed: null, adjusted: false, assumedAngles: assumed, error: 'Il faut au moins 3 murs.' };
  const missing = walls.map((w, i) => (w.len == null || !(w.len > 0) ? i : -1)).filter((i) => i >= 0);
  if (missing.length > 1) return { pts: [], gap: 0, computed: null, adjusted: false, assumedAngles: assumed, error: 'Une seule longueur peut rester vide (elle est alors calculée). Renseigne les autres murs.' };
  const ang = (i: number) => walls[i].angle ?? 90;
  // on démarre au mur qui suit la longueur manquante pour que l'inconnue soit le dernier mur parcouru
  const start = missing.length ? (missing[0] + 1) % n : 0;
  const order = Array.from({ length: n }, (_, k) => (start + k) % n);
  const pts: [number, number][] = [[0, 0]]; let d: [number, number] = [1, 0];
  for (let k = 0; k < n - (missing.length ? 1 : 0); k++) {
    const i = order[k], L = walls[i].len as number, p = pts[pts.length - 1];
    pts.push([p[0] + d[0] * L, p[1] + d[1] * L]);
    d = rot(d, 180 - ang(order[(k + 1) % n]));
  }
  let computed: TraverseResult['computed'] = null, gap = 0, adjusted = false;
  if (missing.length) {
    const p = pts[pts.length - 1], len = Math.hypot(p[0], p[1]);
    if (len < 1) return { pts: [], gap: 0, computed: null, adjusted: false, assumedAngles: assumed, error: 'Le mur calculé serait de longueur nulle : vérifie les angles.' };
    // angles réels aux deux extrémités du mur calculé (ceux saisis pour ces sommets ne servent alors qu'à contrôler)
    computed = { wall: missing[0], len };
  } else {
    const p = pts.pop() as [number, number]; gap = Math.hypot(p[0], p[1]);
    if (gap > 0.05) {
      if (gap > tol) {
        return { pts: pts.map(([x, z]) => ({ x, z })), gap, computed: null, adjusted: false, assumedAngles: assumed, error: `Le plan ne se referme pas : écart de ${fmtLen(gap)}. Vérifie une longueur ou un angle, ou laisse une longueur vide pour la calculer.` };
      }
      // Bowditch : correction proportionnelle à la longueur cumulée
      const tot = order.reduce((s, i) => s + (walls[i].len as number), 0); let cum = 0;
      for (let k = 1; k < pts.length; k++) { cum += walls[order[k - 1]].len as number; pts[k] = [pts[k][0] - (p[0] * cum) / tot, pts[k][1] - (p[1] * cum) / tot]; }
      adjusted = true;
    }
  }
  // remet les sommets dans l'ordre des murs saisis (sommet i = début du mur i)
  const out: { x: number; z: number }[] = new Array(n);
  order.forEach((i, k) => { out[i] = { x: pts[k][0], z: pts[k][1] }; });
  if (computed) { const t = realAngles(out); computed.angle = t[(computed.wall + 1) % n]; }
  if (selfIntersects(out)) return { pts: out, gap, computed, adjusted, assumedAngles: assumed, error: 'Les murs se croisent : vérifie les angles (angle intérieur, mesuré côté pièce).' };
  return { pts: out, gap, computed, adjusted, assumedAngles: assumed };
}
/** Angles intérieurs réels d'un contour parcouru dans le sens de la construction. */
export function realAngles(v: { x: number; z: number }[]) {
  return v.map((c, i) => {
    const p = v[(i - 1 + v.length) % v.length], nx = v[(i + 1) % v.length], a = [p.x - c.x, p.z - c.z], b = [nx.x - c.x, nx.z - c.z];
    let g = (Math.atan2(b[0] * a[1] - b[1] * a[0], b[0] * a[0] + b[1] * a[1]) * 180) / Math.PI; if (g < 0) g += 360; return g;
  });
}
function selfIntersects(v: { x: number; z: number }[]) {
  const n = v.length, cross = (a: any, b: any, c: any) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i + 1 || (i === 0 && j === n - 1)) continue;
    const a = v[i], b = v[(i + 1) % n], c = v[j], d = v[(j + 1) % n];
    if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return true;
  }
  return false;
}

// ─── Mesure sur photo ──────────────────────────────────────────────────────
type P2 = [number, number];
/** Homographie 3×3 (h33 = 1) qui envoie 4 points source sur 4 points destination. null si dégénérée. */
export function homography(src: P2[], dst: P2[]): number[] | null {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  // élimination de Gauss avec pivot partiel
  for (let c = 0; c < 8; c++) {
    let piv = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    if (Math.abs(A[piv][c]) < 1e-12) return null; [A[c], A[piv]] = [A[piv], A[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
  }
  return [...A.map((r, i) => r[8] / r[i]), 1];
}
export function applyH(H: number[], [x, y]: P2): P2 { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; }
/** Coins d'un quadrilatère cliqués dans n'importe quel ordre → ordre haut-gauche, haut-droit, bas-droit, bas-gauche. */
export function orderQuad(q: P2[]): P2[] {
  const c = [q.reduce((s, p) => s + p[0], 0) / 4, q.reduce((s, p) => s + p[1], 0) / 4];
  const s = [...q].sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0]));
  // s commence au coin le plus « en haut à gauche » (angle ≈ -135°)
  let k = 0, best = Infinity; s.forEach((p, i) => { const v = p[0] + p[1]; if (v < best) { best = v; k = i; } });
  return [...s.slice(k), ...s.slice(0, k)];
}
function isConvexQuad(q: P2[]) {
  let sign = 0;
  for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4]; const z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(z) < 1e-6) return false; if (!sign) sign = Math.sign(z); else if (Math.sign(z) !== sign) return false; }
  return true;
}
/** Étalonnage par rectangle de référence (W × H cm) : ses 4 coins sur la photo → plan métrique. */
export interface PlaneCal { kind: 'rect'; H: number[]; quad: P2[]; refW: number; refH: number }
export interface SegCal { kind: 'segment'; a: P2; b: P2; cm: number }
export type PhotoCal = PlaneCal | SegCal;
export function calibrateRect(quadPx: P2[], refW: number, refH: number): PlaneCal | string {
  if (quadPx.length !== 4) return 'Place les 4 coins de l’objet de référence.';
  if (!(refW > 0 && refH > 0)) return 'Indique les dimensions réelles de l’objet de référence.';
  const q = orderQuad(quadPx); if (!isConvexQuad(q)) return 'Les 4 coins ne forment pas un quadrilatère : replace-les sur les angles de l’objet.';
  // le plus long côté sur la photo correspond au plus long côté réel
  const top = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), left = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]);
  const [W, Hh] = (top >= left) === (refW >= refH) ? [refW, refH] : [refH, refW];
  const H = homography(q, [[0, 0], [W, 0], [W, Hh], [0, Hh]]); if (!H) return 'Étalonnage impossible avec ces 4 points.';
  return { kind: 'rect', H, quad: q, refW: W, refH: Hh };
}
export function calibrateSegment(a: P2, b: P2, cm: number): SegCal | string {
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 10) return 'Les deux points de référence sont trop proches.';
  if (!(cm > 0)) return 'Indique la longueur réelle de la référence.'; return { kind: 'segment', a, b, cm };
}
export function photoDistance(cal: PhotoCal, a: P2, b: P2) {
  if (cal.kind === 'segment') return (Math.hypot(b[0] - a[0], b[1] - a[1]) * cal.cm) / Math.hypot(cal.b[0] - cal.a[0], cal.b[1] - cal.a[1]);
  const A = applyH(cal.H, a), B = applyH(cal.H, b); return Math.hypot(B[0] - A[0], B[1] - A[1]);
}
/**
 * Tolérance d'une mesure sur photo : on décale chaque point cliqué (référence comprise) de ±`px` pixels
 * selon un motif fixe et on garde le plus grand écart. Reflète la taille de la référence, la distance et l'effet de perspective.
 */
export function photoTolerance(cal: PhotoCal, a: P2, b: P2, px = 3): number {
  const base = photoDistance(cal, a, b), dirs: P2[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7]];
  const j = (p: P2, k: number): P2 => [p[0] + dirs[k % 8][0] * px, p[1] + dirs[k % 8][1] * px];
  let worst = 0;
  for (let k = 0; k < 8; k++) {
    let c: PhotoCal | string;
    if (cal.kind === 'rect') c = calibrateRect(cal.quad.map((p, i) => j(p, k + i * 3)), cal.refW, cal.refH);
    else c = calibrateSegment(j(cal.a, k), j(cal.b, k + 4), cal.cm);
    if (typeof c === 'string') continue;
    worst = Math.max(worst, Math.abs(photoDistance(c, j(a, k + 1), j(b, k + 5)) - base));
  }
  return worst;
}
/** Angle (°) au sommet b formé par a-b-c dans l'image. */
export function angle3(a: P2, b: P2, c: P2) {
  const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]];
  return (Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]) || 1)))) * 180) / Math.PI;
}
export const REFERENCES: { id: string; label: string; w: number; h: number }[] = [
  { id: 'a4', label: 'Feuille A4 (21 × 29,7 cm)', w: 21, h: 29.7 },
  { id: 'card', label: 'Carte bancaire (8,56 × 5,40 cm)', w: 8.56, h: 5.398 },
  { id: 'a3', label: 'Feuille A3 (29,7 × 42 cm)', w: 29.7, h: 42 },
  { id: 'letter', label: 'Feuille US Letter (21,6 × 27,9 cm)', w: 21.59, h: 27.94 },
  { id: 'custom', label: 'Autre objet rectangulaire (je saisis ses cotes)', w: 0, h: 0 },
];

// ─── Capteurs : gravité → inclinaisons ────────────────────────────────────
// iOS et Android renvoient la gravité avec des signes opposés : on n'utilise que des RAPPORTS (atan(a/b)),
// qui ne changent pas quand le vecteur est inversé. Mêmes résultats sur les deux systèmes.
export interface G3 { x: number; y: number; z: number }
const deg = (r: number) => (r * 180) / Math.PI;
/** Téléphone posé à plat (écran vers le ciel) : inclinaison gauche-droite (x), avant-arrière (y), totale. */
export function flatTilt(g: G3) {
  const tx = deg(Math.atan2(g.x, Math.abs(g.z))) * Math.sign(g.z || 1), ty = deg(Math.atan2(g.y, Math.abs(g.z))) * Math.sign(g.z || 1);
  const total = deg(Math.atan2(Math.hypot(g.x, g.y), Math.abs(g.z)));
  return { x: tx, y: ty, total };
}
/** Téléphone posé sur une tranche (écran vertical) : inclinaison de cette tranche par rapport à l'horizontale, -90..90.
 *  `long` = posé sur la grande tranche (paysage), sinon sur la petite (portrait). */
export function edgeAngle(g: G3, long = true) {
  const [a, b] = long ? [g.y, g.x] : [g.x, g.y];
  return Math.abs(b) < 1e-9 ? (a === 0 ? 0 : 90 * Math.sign(a)) : deg(Math.atan(a / b));
}
/** Part de la gravité hors du plan de l'écran : au-delà de ~0,26 (15°), la mesure sur tranche n'est plus fiable. */
export const offPlane = (g: G3) => Math.abs(g.z) / (Math.hypot(g.x, g.y, g.z) || 1);
/** Le téléphone est-il plutôt à plat (|z| domine) ou debout ? */
export const isFlat = (g: G3) => Math.abs(g.z) > Math.hypot(g.x, g.y);
export const norm180 = (a: number) => { let x = ((a + 180) % 360 + 360) % 360 - 180; if (x === -180) x = 180; return x; };
/** Pente en % d'un angle depuis l'horizontale. */
export const slopePct = (d: number) => Math.tan((d * Math.PI) / 180) * 100;
/** Moyenne glissante simple pour stabiliser l'affichage. */
export function smooth(prev: number | null, v: number, k = 0.2) { return prev == null ? v : prev + (v - prev) * k; }

// ─── Relevé → pièce du projet ──────────────────────────────────────────────
export interface RoomSurvey {
  name: string; height: number | null; heightPrecision: Precision;
  outline: { x: number; z: number }[]; wallPrecision: Precision[];
  openings: { sheet: OpeningSheet; precision: Precision; label: string }[];
}
export interface SurveyIssue { level: 'err' | 'warn'; text: string }
const isReal = (p?: Precision) => p === 'mesure';
const latest = (ms: Measure[], k: MKind) => ms.filter((m) => m.kind === k).sort((a, b) => b.date - a.date)[0];
/** Regroupe les mesures d'une pièce (et son plan s'il existe) en relevé exploitable. */
export function surveyFromMeasures(name: string, ms: Measure[], plan?: SurveyPlan): { survey: RoomSurvey | null; issues: SurveyIssue[] } {
  const issues: SurveyIssue[] = [], H = latest(ms, 'hauteur');
  const openings = ms.filter((m) => m.kind === 'ouverture' && m.opening).map((m) => ({ sheet: m.opening as OpeningSheet, precision: m.precision, label: m.label }));
  let outline: { x: number; z: number }[] = [], wallPrecision: Precision[] = [];
  let height = H?.value ?? null, hp: Precision = H?.precision ?? 'estime';
  if (plan) {
    const t = traverse(plan.walls); if (t.error) { issues.push({ level: 'err', text: 'Plan 2D : ' + t.error }); return { survey: null, issues }; }
    outline = t.pts; wallPrecision = plan.walls.map((w, i) => (t.computed?.wall === i ? 'calcule' : w.precision));
    if (t.adjusted) issues.push({ level: 'warn', text: `Plan 2D : écart de fermeture de ${fmtLen(t.gap)} réparti sur les murs.` });
    if (t.assumedAngles.length) issues.push({ level: 'warn', text: `Plan 2D : angle supposé à 90° pour ${t.assumedAngles.map((i) => 'mur ' + wallLetter(i)).join(', ')}.` });
    if (plan.height != null) { height = plan.height; hp = plan.heightPrecision; }
  } else {
    const L = latest(ms, 'longueur'), W = latest(ms, 'largeur');
    if (!L || !W) { issues.push({ level: 'err', text: 'Il manque ' + [!W && 'la largeur', !L && 'la longueur'].filter(Boolean).join(' et ') + ' de la pièce (ou un plan 2D).' }); return { survey: null, issues }; }
    outline = rectOutlinePts(W.value, L.value); wallPrecision = [W.precision, L.precision, W.precision, L.precision];
    issues.push({ level: 'warn', text: 'Pièce supposée rectangulaire (angles à 90°). Pour une forme irrégulière, utilise le Plan de mesure 2D.' });
  }
  if (height == null) { issues.push({ level: 'warn', text: 'Hauteur sous plafond non mesurée : 250 cm utilisés et marqués « estimés ».' }); height = 250; hp = 'estime'; }
  const walls = outline.map((p, i) => { const q = outline[(i + 1) % outline.length]; return Math.hypot(q.x - p.x, q.z - p.z); });
  for (const o of openings) {
    const s = o.sheet;
    if (s.wall == null) issues.push({ level: 'warn', text: `${o.label} : mur non indiqué, placée sur le mur A (à déplacer dans le plan).` });
    const wi = s.wall ?? 0, L = walls[wi];
    if (L == null) { issues.push({ level: 'err', text: `${o.label} : le mur ${wallLetter(wi)} n’existe pas dans ce relevé.` }); continue; }
    if (s.w > L) issues.push({ level: 'err', text: `${o.label} : ${fmtLen(s.w)} de large ne tient pas sur le mur ${wallLetter(wi)} (${fmtLen(L)}). Elle ne sera pas placée.` });
    else if (s.offset != null && s.offset + s.w > L + 0.5) issues.push({ level: 'err', text: `${o.label} : position + largeur (${fmtLen(s.offset + s.w)}) dépasse le mur ${wallLetter(wi)} (${fmtLen(L)}). Elle ne sera pas placée.` });
    if ((s.sill ?? 0) + s.h > (height as number)) issues.push({ level: 'err', text: `${o.label} : appui + hauteur (${fmtLen((s.sill ?? 0) + s.h)}) dépasse la hauteur sous plafond. Elle ne sera pas placée.` });
  }
  return { survey: { name, height, heightPrecision: hp, outline, wallPrecision, openings }, issues };
}
/** Pièce du modèle EXISTANT (même format que l'éditeur 2D/3D) à partir d'un relevé. Rien n'est inventé : les valeurs
 *  non mesurées restent marquées « estimées » ; une ouverture qui ne tient pas n'est pas posée. */
export function roomFromSurvey(s: RoomSurvey): { room: Room; skipped: string[] } {
  const b = s.outline.reduce((a, p) => ({ w: Math.max(a.w, p.x), l: Math.max(a.l, p.z) }), { w: 0, l: 0 });
  const allW = s.wallPrecision.every(isReal);
  const r = newRoom(s.name, b.w, b.l, s.height as number, { width: allW, length: allW, height: isReal(s.heightPrecision) });
  const rect = s.outline.length === 4 && ['N', 'E', 'S', 'W'];
  r.outline = s.outline.map((p, i) => ({ id: rect ? rect[i] : uid('v'), x: p.x, z: p.z }));
  r.measuredWalls = Object.fromEntries(r.outline.map((v, i) => [v.id, isReal(s.wallPrecision[i])]));
  const walls = roomWalls(r), skipped: string[] = [];
  const kept: Opening[] = [];
  for (const o of s.openings) {
    const t = o.sheet, w = walls[t.wall ?? 0], ty = OPENING_TYPES.find((x) => x.v === t.type);
    const sill = t.sill ?? (ty?.sill ?? 0);
    if (!w || t.w > w.len || sill + t.h > (s.height as number) || (t.offset != null && t.offset + t.w > w.len + 0.5)) { skipped.push(o.label); continue; }
    const u = t.offset ?? Math.max(0, (w.len - t.w) / 2);
    kept.push({ id: uid('op'), kind: ty?.door ? 'door' : 'window', wall: w.id, u, v: sill, w: t.w, h: t.h, measured: isReal(o.precision) && t.offset != null && (ty?.door || t.sill != null), name: o.label });
  }
  r.openings = kept;
  normalize(r);
  return { room: r, skipped };
}

// ─── Export ────────────────────────────────────────────────────────────────
const csvCell = (v: unknown) => { const s = v == null ? '' : String(v); return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
/** CSV « ; » + BOM : s'ouvre directement dans Excel / Numbers en français. */
export function measuresCSV(ms: Measure[], projectName: (id?: string) => string | undefined = () => undefined) {
  const head = ['Date', 'Projet', 'Bâtiment', 'Étage', 'Pièce', 'Type', 'Libellé', 'Valeur', 'Unité', 'Tolérance ±', 'Méthode', 'Précision', 'Ouverture', 'Commentaire'];
  const unit: Record<MUnit, string> = { cm: 'cm', deg: '°', m2: 'm²', m3: 'm³', '%': '%' };
  const rows = ms.map((m) => [
    new Date(m.date).toLocaleString('fr-FR'), projectName(m.site.projectId) ?? '', m.site.building, m.site.floor, m.site.room, KIND_LABEL[m.kind], m.label,
    String(Math.round(m.value * 100) / 100).replace('.', ','), unit[m.unit], m.tolerance != null ? String(Math.round(m.tolerance * 10) / 10).replace('.', ',') : '',
    METHOD_LABEL[m.method], PRECISION_LABEL[m.precision],
    m.opening ? `${OPENING_TYPES.find((t) => t.v === m.opening!.type)?.label ?? ''} ${m.opening.w}×${m.opening.h}${m.opening.wall != null ? ' mur ' + wallLetter(m.opening.wall) : ''}` : '', m.note,
  ]);
  return '﻿' + [head, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
}
