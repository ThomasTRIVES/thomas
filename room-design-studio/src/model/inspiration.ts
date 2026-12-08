// ─────────────────────────────────────────────────────────────────────────────
// Inspirations (module « Pinterest & inspiration ») : données et logique pure.
// Règles : aucune fausse donnée. L'analyse distingue ce qui est MESURÉ (palette
// calculée localement sur les pixels), RECONNU par l'IA, SUPPOSÉ par l'IA, ou
// SAISI par l'utilisateur. Une inspiration reste une référence visuelle : on ne
// reconstruit jamais « exactement » une pièce à partir d'une photo.
// ─────────────────────────────────────────────────────────────────────────────
import type { Item, Room } from './types';
import { allSubs, colorFamily, nearestColorName, type LibMeta, type LibObject, type SubCat, genericObject } from './library';
import { MATERIALS, type Material } from './materials';
import { halfExtent, itemRect, rectInsideRoom, rectsOverlap, roomWalls } from './geometry';

export type Certainty = 'mesure' | 'reconnu' | 'suppose' | 'toi';
export const CERTAINTY_LABEL: Record<Certainty, string> = { mesure: 'mesuré sur l’image', reconnu: 'reconnu par l’IA', suppose: 'supposé par l’IA', toi: 'indiqué par toi' };
export type SeenKind = 'meuble' | 'luminaire' | 'plante' | 'textile' | 'deco' | 'revetement';
export interface SeenItem { label: string; kind: SeenKind; sub?: string; color?: string; material?: string; sure: Certainty }
export interface Labeled { label: string; sure: Certainty }
export interface InspoAnalysis {
  at: number; by: 'ia';
  style?: Labeled; materials: Labeled[]; items: SeenItem[];
  floor?: Labeled; walls?: Labeled; layout?: string; lighting?: string; remarks?: string; roomType?: Labeled;
}
export type Budget = '' | 'eco' | 'moyen' | 'premium';
export const BUDGET_LABEL: Record<Budget, string> = { '': 'Non renseigné', eco: 'Petit budget', moyen: 'Budget moyen', premium: 'Haut de gamme' };
export type InspoSource = 'fichier' | 'pinterest' | 'lien' | 'partage' | 'pinterest-api';
export const SOURCE_LABEL: Record<InspoSource, string> = { fichier: 'Image importée', pinterest: 'Lien Pinterest', lien: 'Lien web', partage: 'Partagé vers l’app', 'pinterest-api': 'Compte Pinterest' };

export interface Inspo {
  id: string; name: string; note: string; addedAt: number;
  category?: string;                     // ancien classement (v0.1) : migré en tableau
  boards?: string[]; tags?: string[]; favorite?: boolean;
  source?: InspoSource; sourceUrl?: string; author?: string;
  imgW?: number; imgH?: number;
  room?: string; style?: string; budget?: Budget; surface?: number;
  palette?: { hex: string; share: number }[];   // MESURÉE localement
  analysis?: InspoAnalysis;                       // IA (si configurée)
  manual?: SeenItem[];                            // éléments repérés par l'utilisateur
}
export interface Board { id: string; name: string; order: string[]; createdAt: number }

export const DEFAULT_BOARDS = ['Ma future chambre', 'Mon futur salon', 'Cuisine idéale', 'Salle de bain', 'Jardin et terrasse', 'Future maison', 'Bureau', 'Éclairage', 'Mobilier', 'Idées de rangement', 'Matériaux et couleurs'];
export const STYLES = ['Moderne', 'Contemporain', 'Scandinave', 'Japandi', 'Minimaliste', 'Industriel', 'Bohème', 'Classique', 'Art déco', 'Rustique', 'Méditerranéen', 'Cosy'];
export const MATERIAL_WORDS = ['Bois', 'Chêne', 'Noyer', 'Rotin', 'Lin', 'Velours', 'Bouclette', 'Cuir', 'Métal', 'Laiton', 'Marbre', 'Pierre', 'Béton', 'Verre', 'Céramique', 'Terracotta', 'Brique', 'Papier peint', 'Moquette'];
export const EXAMPLE_QUERIES = ['Chambre moderne et chaleureuse', 'Chambre avec dressing intégré', 'Bureau minimaliste en bois', 'Salon contemporain beige', 'Salle de bain avec douche italienne', 'Cuisine avec îlot central', 'Jardin avec piscine', 'Décoration murale avec maillots de sport', 'Éclairage indirect LED', 'Petit appartement optimisé', 'Maison contemporaine à étage'];

// ── Pinterest : liens (aucune donnée inventée, aucun mot de passe) ─────────────
export const pinterestSearchUrl = (q: string) => `https://www.pinterest.fr/search/pins/?q=${encodeURIComponent(q.trim())}`;
export function isPinterestUrl(raw: string): boolean {
  try { const h = new URL(raw.trim()).hostname.toLowerCase(); return h === 'pin.it' || /(^|\.)pinterest\.[a-z.]{2,6}$/.test(h); } catch { return false; }
}
export const pinIdOf = (raw: string) => /\/pin\/(?:[^/]*--)?(\d{6,})/.exec(raw)?.[1];
/** Premier lien http(s) trouvé dans un texte partagé (« Regarde cette épingle https://pin.it/… »). */
export const firstUrl = (t: string) => /https?:\/\/[^\s<>"']+/i.exec(t ?? '')?.[0]?.replace(/[).,;!?]+$/, '');
/** Épingle de l'API Pinterest v5 → format interne (seulement les champs réellement fournis). */
export interface PinHit { id: string; title: string; description: string; link: string; image: string; w?: number; h?: number; boardId?: string; url: string }
export function normalizePin(p: any): PinHit | null {
  if (!p || typeof p.id !== 'string') return null;
  const imgs = p.media?.images ?? {}; const pick = imgs['1200x'] ?? imgs['600x'] ?? imgs.originals ?? imgs['400x300'] ?? imgs['150x150'];
  if (!pick?.url) return null;
  return { id: p.id, title: String(p.title ?? ''), description: String(p.description ?? ''), link: String(p.link ?? ''), image: pick.url, w: pick.width, h: pick.height, boardId: p.board_id, url: `https://www.pinterest.com/pin/${p.id}/` };
}

// ── Palette mesurée (k-moyennes déterministes sur les pixels) ─────────────────
export function paletteFromPixels(px: Uint8ClampedArray | number[], k = 5): { hex: string; share: number }[] {
  const pts: [number, number, number][] = [];
  for (let i = 0; i + 3 < px.length; i += 4) if (px[i + 3] >= 128) pts.push([px[i], px[i + 1], px[i + 2]]);
  if (!pts.length) return [];
  const d2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // initialisation « k-means++ » déterministe : le point le plus éloigné des centres déjà choisis
  const mean = [0, 1, 2].map((c) => pts.reduce((s, p) => s + p[c], 0) / pts.length);
  const C: number[][] = [pts.reduce((b, p) => (d2(p, mean) < d2(b, mean) ? p : b), pts[0]).slice()];
  while (C.length < k) { let best = pts[0], bd = -1; for (const p of pts) { const d = Math.min(...C.map((c) => d2(p, c))); if (d > bd) { bd = d; best = p; } } if (bd <= 0) break; C.push(best.slice()); }
  const lab = new Array(pts.length).fill(0);
  for (let it = 0; it < 12; it++) {
    pts.forEach((p, i) => { let bi = 0, bd = Infinity; C.forEach((c, j) => { const d = d2(p, c); if (d < bd) { bd = d; bi = j; } }); lab[i] = bi; });
    C.forEach((c, j) => { let n = 0; const s = [0, 0, 0]; pts.forEach((p, i) => { if (lab[i] === j) { n++; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } }); if (n) { c[0] = s[0] / n; c[1] = s[1] / n; c[2] = s[2] / n; } });
  }
  const counts = C.map((_, j) => lab.filter((l) => l === j).length);
  const hx = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
  return C.map((c, j) => ({ hex: '#' + hx(c[0]) + hx(c[1]) + hx(c[2]), share: counts[j] / pts.length })).filter((c) => c.share >= 0.03).sort((a, b) => b.share - a.share);
}
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const colorDist = (a: string, b: string) => { const [r, g, bb] = rgb(a), [R, G, B] = rgb(b); return Math.sqrt(2 * (r - R) ** 2 + 4 * (g - G) ** 2 + 3 * (bb - B) ** 2); };
export const lightness = (h: string) => { const [r, g, b] = rgb(h).map((v) => v / 255); return (Math.max(r, g, b) + Math.min(r, g, b)) / 2; };
export const saturation = (h: string) => { const [r, g, b] = rgb(h).map((v) => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); };
export const paletteNames = (p: { hex: string }[] = []) => [...new Set(p.map((c) => nearestColorName(c.hex)))];
export const paletteFamilies = (p: { hex: string }[] = []) => [...new Set(p.map((c) => colorFamily(c.hex)))];

/** Tous les éléments repérés (IA + saisie), sans doublon. */
export function seenOf(i: Inspo): SeenItem[] {
  const out: SeenItem[] = []; const key = (s: SeenItem) => (s.sub ?? s.label.toLowerCase());
  for (const s of [...(i.manual ?? []), ...(i.analysis?.items ?? [])]) if (!out.some((o) => key(o) === key(s))) out.push(s);
  return out;
}
export const materialsOf = (i: Inspo) => [...new Set([...(i.analysis?.materials ?? []).map((m) => m.label), ...(i.tags ?? []).filter((t) => MATERIAL_WORDS.some((w) => w.toLowerCase() === t.toLowerCase()))])];
export const styleOf = (i: Inspo) => i.style || i.analysis?.style?.label || '';

// ── Recherche et filtres (dans MES inspirations : jamais de faux résultats) ────
export interface InspoFilter { q: string; board: string; favorites: boolean; room: string; style: string; color: string; material: string; furniture: string; budget: Budget | 'all'; minSurface?: number; maxSurface?: number }
export const emptyInspoFilter = (): InspoFilter => ({ q: '', board: '', favorites: false, room: '', style: '', color: '', material: '', furniture: '', budget: 'all' });
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function inspoText(i: Inspo, boards: Board[], meta?: LibMeta): string {
  const subs = meta ? allSubs(meta) : [];
  return norm([i.name, i.note, i.author, i.room, styleOf(i), ...(i.tags ?? []), ...boards.filter((b) => i.boards?.includes(b.id)).map((b) => b.name),
    ...paletteNames(i.palette), ...materialsOf(i), ...seenOf(i).map((s) => `${s.label} ${subs.find((x) => x.id === s.sub)?.label ?? ''}`),
    i.analysis?.layout, i.analysis?.lighting, i.analysis?.floor?.label, i.analysis?.walls?.label, i.analysis?.roomType?.label].filter(Boolean).join(' '));
}
export function filterInspos(list: Inspo[], f: InspoFilter, boards: Board[], meta?: LibMeta): Inspo[] {
  const words = norm(f.q).split(/\s+/).filter((w) => w.length > 1 && !['et', 'de', 'des', 'du', 'la', 'le', 'les', 'en', 'avec', 'un', 'une', 'a'].includes(w));
  return list.filter((i) => {
    if (f.board && !i.boards?.includes(f.board)) return false;
    if (f.favorites && !i.favorite) return false;
    if (f.room && i.room !== f.room) return false;
    if (f.style && norm(styleOf(i)) !== norm(f.style)) return false;
    if (f.color && !paletteFamilies(i.palette).includes(f.color)) return false;
    if (f.material && !materialsOf(i).some((m) => norm(m).includes(norm(f.material)))) return false;
    if (f.furniture && !seenOf(i).some((s) => s.sub === f.furniture)) return false;
    if (f.budget !== 'all' && (i.budget ?? '') !== f.budget) return false;
    if (f.minSurface != null && !(i.surface != null && i.surface >= f.minSurface)) return false;
    if (f.maxSurface != null && !(i.surface != null && i.surface <= f.maxSurface)) return false;
    if (words.length) { const t = inspoText(i, boards, meta); return words.every((w) => t.includes(w.replace(/s$/, ''))); }
    return true;
  });
}
/** Ordre d'affichage d'un tableau (ordre libre choisi par l'utilisateur, puis les plus récentes). */
export function orderInBoard(list: Inspo[], b?: Board): Inspo[] {
  if (!b) return [...list].sort((x, y) => y.addedAt - x.addedAt);
  const pos = (id: string) => { const k = b.order.indexOf(id); return k < 0 ? Infinity : k; };
  return [...list].sort((x, y) => pos(x.id) - pos(y.id) || y.addedAt - x.addedAt);
}
/** Déplace une image d'un cran (ou à un index) dans l'ordre d'un tableau. */
export function reorder(b: Board, visibleIds: string[], id: string, to: number): Board {
  const ids = visibleIds.filter((x) => x !== id); ids.splice(Math.max(0, Math.min(ids.length, to)), 0, id);
  return { ...b, order: [...ids, ...b.order.filter((x) => !ids.includes(x))] };
}
export function moveToBoard(i: Inspo, from: string | undefined, to: string): Inspo {
  const bs = (i.boards ?? []).filter((b) => b !== from); return { ...i, boards: bs.includes(to) ? bs : [...bs, to] };
}

// ── Correspondances avec la bibliothèque ───────────────────────────────────
/** Devine la sous-catégorie d'un libellé libre (« canapé en lin » → canapes). */
export function guessSub(label: string, meta: LibMeta, kind?: SeenKind): SubCat | undefined {
  const t = norm(label); const words = t.split(/[^a-z0-9]+/).filter((w) => w.length > 2).map((w) => w.replace(/(aux|s|x)$/, ''));
  let best: SubCat | undefined, bs = 0;
  for (const s of allSubs(meta)) {
    if (kind === 'revetement' ? !(s.kind === 'sol' || s.kind === 'mur') : s.kind === 'sol' || s.kind === 'mur') continue;
    const sl = norm(s.label); const sw = sl.split(/[^a-z0-9]+/).filter((w) => w.length > 2).map((w) => w.replace(/(aux|s|x)$/, ''));
    let sc = 0; for (const w of words) { if (sw[0] === w) sc += 3; else if (sw.includes(w)) sc += 1.5; else if (sl.includes(w)) sc += 0.5; }
    if (s.cat === 'exterieur' && !/ext|jardin|terrasse/.test(t)) sc -= 1;
    if (sc > bs) { bs = sc; best = s; }
  }
  return bs >= 1.5 ? best : undefined;
}
export interface Match { seen: SeenItem; sub?: SubCat; own: LibObject[]; generic?: LibObject }
/** Pour chaque élément repéré : mes objets de la même sous-catégorie (les plus proches en couleur d'abord), sinon le modèle générique. */
export function libraryMatches(i: Inspo, objects: LibObject[], meta: LibMeta): Match[] {
  const subs = allSubs(meta);
  return seenOf(i).map((s) => {
    const sub = s.sub ? subs.find((x) => x.id === s.sub) : guessSub(s.label, meta, s.kind);
    const ref = s.color ?? i.palette?.[0]?.hex;
    const own = sub ? objects.filter((o) => o.sub === sub.id).sort((a, b) => (ref ? colorDist(a.color, ref) - colorDist(b.color, ref) : 0)) : [];
    return { seen: s, sub, own, generic: sub ? genericObject(meta, sub.id) : undefined };
  });
}

// ── « Reproduire cette ambiance » : plan appliqué à une pièce EXISTANTE ──────
export interface AmbianceLine { match: Match; obj?: LibObject; item?: Item; ok: boolean; why: string; estimated: boolean }
export interface AmbiancePlan { wall?: { hex: string; name: string; why: string }; accent?: { hex: string; name: string }; floor?: { mat: Material; why: string }; lines: AmbianceLine[]; room: Room }
/** Matériau de sol correspondant à un libellé (« parquet chêne clair » → chene-clair). Rien si aucune correspondance claire. */
export function floorMaterialFor(label: string | undefined): Material | undefined {
  if (!label) return undefined; const t = norm(label);
  const rules: [RegExp, string][] = [[/chene (clair|blanchi)|bois clair|blond/, 'chene-clair'], [/noyer|bois fonce/, 'noyer'], [/parquet|chene|bois/, 'chene'], [/beton cire/, 'beton-cire'], [/beton/, 'beton-brut'], [/marbre noir/, 'marbre-noir'], [/marbre/, 'marbre-blanc'], [/travertin/, 'travertin'], [/tomette|terre cuite|terracotta/, 'terre-cuite'], [/zellige/, 'zellige'], [/carrel|gres|ceram/, 'gres-cerame'], [/vinyle|lvt/, 'vinyle'], [/pierre/, 'pierre-naturelle']];
  for (const [re, id] of rules) if (re.test(t)) { const m = MATERIALS.find((x) => x.id === id && x.uses.includes('sol')); if (m) return m; }
  return MATERIALS.find((m) => m.uses.includes('sol') && t.includes(norm(m.label)));
}
/** Emplacement libre au sol, ou null si l'objet ne tient nulle part (jamais forcé au centre). */
export function fitFreeSpot(room: Room, it: Item): { x: number; z: number } | null {
  const ext = halfExtent(it.w / 2, it.d / 2, (it.rotY * Math.PI) / 180); const solids = room.items.filter((i) => !i.mount && i.y < 1 && i.type !== 'rug');
  let best: { x: number; z: number; d: number } | null = null;
  for (let x = ext.ex; x <= room.width - ext.ex; x += 10) for (let z = ext.ez; z <= room.length - ext.ez; z += 10) {
    const r = itemRect(room, { ...it, x, z }); if (!rectInsideRoom(room, r)) continue;
    if (it.type !== 'rug' && solids.some((s) => rectsOverlap(r, itemRect(room, s)))) continue;
    const d = Math.hypot(x - room.width / 2, z - room.length / 2); if (!best || d < best.d) best = { x, z, d };
  }
  return best && { x: best.x, z: best.z };
}
/** Emplacement libre sur un mur (objets muraux), ou null. */
export function fitWallSpot(room: Room, it: Item): { wall: string; u: number; v: number } | null {
  if (!it.mount) return null; const v = Math.min(it.mount.v, room.height - it.h / 2 - 1); if (v - it.h / 2 < 0) return null;
  for (const w of [...roomWalls(room)].sort((a, b) => b.len - a.len)) {
    if (w.len < it.w + 10) continue;
    const busy = [...room.items.filter((i) => i.mount?.wall === w.id).map((i) => [i.mount!.u - i.w / 2, i.mount!.u + i.w / 2]), ...room.openings.filter((o) => o.wall === w.id).map((o) => [o.u, o.u + o.w])];
    for (let u = w.len / 2; u >= it.w / 2 + 5; u -= 10) for (const uu of [u, w.len - u]) if (uu + it.w / 2 <= w.len - 5 && !busy.some(([a, b]) => uu + it.w / 2 > a - 5 && uu - it.w / 2 < b + 5)) return { wall: w.id, u: uu, v };
  }
  return null;
}
/**
 * Calcule le plan d'ambiance : couleurs (palette mesurée), sol (si l'image le montre), objets
 * (mes objets en priorité, sinon modèle générique signalé « cotes estimées »), posés seulement s'ils tiennent.
 * `toItem` transforme un objet de bibliothèque en élément de scène (fourni par le store, cotes réelles de la fiche).
 */
export function ambiancePlan(i: Inspo, room: Room, objects: LibObject[], meta: LibMeta, toItem: (o: LibObject, r: Room) => Item, opts: { colors?: boolean; floor?: boolean; skip?: string[] } = {}): AmbiancePlan {
  const r: Room = JSON.parse(JSON.stringify(room)); const plan: AmbiancePlan = { lines: [], room: r };
  const pal = i.palette ?? [];
  if (opts.colors !== false && pal.length) {
    const light = [...pal].filter((c) => lightness(c.hex) > 0.62 && saturation(c.hex) < 0.45).sort((a, b) => b.share - a.share)[0];
    if (light) { plan.wall = { hex: light.hex, name: nearestColorName(light.hex), why: `teinte claire dominante mesurée (${Math.round(light.share * 100)} % de l’image)` }; r.wallColors = { '*': light.hex }; r.wallFinish = { '*': 'peinture' }; }
    const acc = [...pal].filter((c) => saturation(c.hex) > 0.25 && lightness(c.hex) > 0.15 && lightness(c.hex) < 0.8).sort((a, b) => saturation(b.hex) - saturation(a.hex))[0];
    if (acc) plan.accent = { hex: acc.hex, name: nearestColorName(acc.hex) };
  }
  const fl = i.analysis?.floor; const mat = opts.floor !== false ? floorMaterialFor(fl?.label) : undefined;
  if (mat && fl) { plan.floor = { mat, why: `${fl.label} (${CERTAINTY_LABEL[fl.sure]})` }; r.floor = { material: mat.floor ?? 'parquet', color: mat.color, label: mat.label }; }
  for (const m of libraryMatches(i, objects, meta)) {
    const key = m.seen.sub ?? m.seen.label;
    if (opts.skip?.includes(key)) continue;
    if (!m.sub) { plan.lines.push({ match: m, ok: false, why: 'Type d’objet non reconnu dans la bibliothèque : choisis une sous-catégorie.', estimated: false }); continue; }
    if (m.sub.kind === 'sol' || m.sub.kind === 'mur' || m.sub.kind === 'porte' || m.sub.kind === 'fenetre') { plan.lines.push({ match: m, ok: false, why: 'Revêtement ou ouverture : à appliquer depuis la bibliothèque (pas posé automatiquement).', estimated: false }); continue; }
    const obj = m.own.find((o) => o.w != null || o.diameter != null) ?? m.generic!;
    const estimated = obj.id.startsWith('gen-') || obj.dimSource === 'estime';
    const it = toItem(obj, r); if (m.seen.color && estimated) it.color = m.seen.color;
    if (it.mount) {
      const s = fitWallSpot(r, it); if (!s) { plan.lines.push({ match: m, obj, ok: false, why: `${Math.round(it.w)} cm : aucun mur libre assez long.`, estimated }); continue; }
      it.mount = { wall: s.wall, u: s.u, v: s.v };
    } else {
      if (it.h + it.y > r.height) { plan.lines.push({ match: m, obj, ok: false, why: `Trop haut (${Math.round(it.h)} cm) pour ${r.height} cm sous plafond.`, estimated }); continue; }
      const s = fitFreeSpot(r, it); if (!s) { plan.lines.push({ match: m, obj, ok: false, why: `${Math.round(it.w)} × ${Math.round(it.d)} cm : ne tient pas dans la place libre de la pièce.`, estimated }); continue; }
      it.x = s.x; it.z = s.z;
    }
    r.items.push(it);
    plan.lines.push({ match: m, obj, item: it, ok: true, why: estimated ? 'Modèle générique : cotes estimées, à remplacer par ton vrai meuble.' : `Ton objet « ${obj.name} » (cotes de la fiche).`, estimated });
  }
  return plan;
}
