// Assistant IKEA : questionnaire → vrais produits du catalogue IKEA (recherche publique) → cotes lues sur la fiche
// du fabricant → sélection qui tient réellement dans la pièce (emprise, hauteur, portes, fenêtres, dégagements) et
// dans le budget. Module pur (sans réseau) : la vérification des fiches est fournie par l'appelant.
import type { Item, Room } from './types';
import { corners, halfExtent, itemRect, pointInPolygon, rectInsideRoom, rectsOverlap, roomWalls, type Rect, distToOutline } from './geometry';

// ── Résultats de la recherche IKEA ─────────────────────────────────────────
export interface IkeaHit {
  id: string; itemNo: string; name: string; typeName: string; measure: string;
  price: number | null; currency: string; url: string; image: string; color: string;
  rating?: number; ratingCount?: number;
}
/** Normalise la réponse JSON de la recherche publique ikea.com (seuls les produits vendus en ligne et avec un prix). */
export function normalizeIkeaSearch(data: unknown): IkeaHit[] {
  const items = ((data as { searchResultPage?: { products?: { main?: { items?: unknown[] } } } })?.searchResultPage?.products?.main?.items ?? []) as { product?: Record<string, unknown> }[];
  const out: IkeaHit[] = [];
  for (const x of items) {
    const p = x?.product; if (!p || typeof p.pipUrl !== 'string' || !/^https:\/\/www\.ikea\.com\//.test(p.pipUrl)) continue;
    const sp = p.salesPrice as { numeral?: number; currencyCode?: string } | undefined;
    out.push({
      id: String(p.id ?? p.itemNo ?? ''), itemNo: String(p.itemNo ?? p.itemNoGlobal ?? ''), name: String(p.name ?? ''), typeName: String(p.typeName ?? ''),
      measure: String(p.itemMeasureReferenceText ?? ''), price: typeof sp?.numeral === 'number' ? sp.numeral : null, currency: sp?.currencyCode ?? 'EUR',
      url: p.pipUrl, image: String(p.mainImageUrl ?? ''), color: String(p.validDesignText ?? ''),
      rating: typeof p.ratingValue === 'number' ? p.ratingValue : undefined, ratingCount: typeof p.ratingCount === 'number' ? p.ratingCount : undefined,
    });
  }
  return out.filter((h) => h.id && h.name);
}

// ── Questionnaire ──────────────────────────────────────────────────────────
export type RoomKind = 'chambre' | 'salon' | 'bureau' | 'salle-a-manger' | 'enfant';
export type StyleId = 'scandinave' | 'naturel' | 'moderne' | 'industriel' | 'cosy' | 'minimaliste';
export interface Brief {
  room: RoomKind; budget: number; style: StyleId; colors: string[]; needs: string[];
  bed: 90 | 140 | 160 | 180; seats: number; clearance: number; // dégagement devant les meubles (cm)
}
export const ROOM_KINDS: { id: RoomKind; label: string }[] = [
  { id: 'chambre', label: 'Chambre' }, { id: 'salon', label: 'Salon' }, { id: 'bureau', label: 'Bureau' }, { id: 'salle-a-manger', label: 'Salle à manger' }, { id: 'enfant', label: 'Chambre d’enfant' },
];
export const STYLES: { id: StyleId; label: string; words: string[] }[] = [
  { id: 'scandinave', label: 'Scandinave', words: ['blanc', 'bouleau', 'chêne', 'gris clair', 'beige', 'frêne'] },
  { id: 'naturel', label: 'Naturel / bohème', words: ['chêne', 'bambou', 'rotin', 'pin', 'naturel', 'beige', 'bouleau', 'noyer', 'jute'] },
  { id: 'moderne', label: 'Moderne', words: ['noir', 'blanc', 'gris', 'anthracite'] },
  { id: 'industriel', label: 'Industriel', words: ['noir', 'brun', 'acier', 'métal', 'gris foncé', 'noyer'] },
  { id: 'cosy', label: 'Cosy / chaleureux', words: ['beige', 'brun', 'vert', 'terracotta', 'naturel', 'gris', 'chêne'] },
  { id: 'minimaliste', label: 'Minimaliste', words: ['blanc', 'gris', 'blanc cassé'] },
];
export const COLOR_CHOICES: { id: string; label: string; words: string[]; hex: string }[] = [
  { id: 'blanc', label: 'Blanc', words: ['blanc'], hex: '#f4f2ee' },
  { id: 'bois-clair', label: 'Bois clair', words: ['chêne', 'bouleau', 'pin', 'frêne', 'naturel', 'bambou'], hex: '#d2b48c' },
  { id: 'bois-fonce', label: 'Bois foncé', words: ['noyer', 'brun', 'teck'], hex: '#6b4a32' },
  { id: 'noir', label: 'Noir', words: ['noir', 'anthracite'], hex: '#222' },
  { id: 'gris', label: 'Gris', words: ['gris'], hex: '#9a9a9a' },
  { id: 'beige', label: 'Beige', words: ['beige', 'blanc cassé', 'crème'], hex: '#e4d7c0' },
  { id: 'vert', label: 'Vert', words: ['vert'], hex: '#5f7d5a' },
  { id: 'bleu', label: 'Bleu', words: ['bleu'], hex: '#4a6a8f' },
];

// ── Besoins (types de meubles) ─────────────────────────────────────────────
export type PlaceKind = 'wall' | 'free' | 'corner' | 'center' | 'beside' | 'with' | 'around' | 'on' | 'mount' | 'ceiling' | 'rug';
export interface Need {
  id: string; label: string; q: (b: Brief) => string; type: RegExp; exclude?: RegExp; measure?: (b: Brief) => RegExp;
  sub: string; place: PlaceKind; clear?: number; minW?: number; weight: number; prio: number; host?: string[]; group: 'Mobilier' | 'Rangement' | 'Lumière' | 'Déco';
}
export const NEEDS: Need[] = [
  { id: 'lit', label: 'Lit', q: (b) => `cadre de lit ${b.bed}x200`, type: /cadre (de )?lit|^lit\b/i, exclude: /enfant|mezzanine|superpos|gigogne|banquette|sommier|matelas|tête de lit|pieds?\b|linge|housse|couette|bébé|cododo|tiroir|accessoire/i, measure: (b) => new RegExp(`\\b${b.bed}x20\\d\\b`), sub: 'lits', place: 'wall', clear: 60, weight: 30, prio: 1, group: 'Mobilier' },
  { id: 'canape', label: 'Canapé', q: () => 'canapé 3 places', type: /canapé/i, exclude: /housse|accoudoir|module|pouf|coussin|méridienne|angle|convertible/i, sub: 'canapes', place: 'wall', clear: 70, weight: 35, prio: 1, group: 'Mobilier' },
  { id: 'armoire', label: 'Armoire', q: () => 'armoire', type: /^armoire|penderie/i, exclude: /intérieur|élément|accessoire|tringle|caisson|porte\b|murale|à pharmacie|à chaussures|enfant/i, sub: 'armoires', place: 'wall', clear: 70, weight: 25, prio: 2, group: 'Rangement' },
  { id: 'bureau', label: 'Bureau', q: () => 'bureau', type: /^bureau/i, exclude: /chaise|lampe|organiseur|tapis|plateau|pied|caisson|gaming|enfant|réglable/i, sub: 'bureaux', place: 'wall', clear: 75, minW: 80, weight: 15, prio: 2, group: 'Mobilier' },
  { id: 'table', label: 'Table à manger', q: (b) => `table ${b.seats} personnes`, type: /^table( extensible| à rallonge)?$/i, exclude: /basse|chevet|appoint|bar|jardin|enfant|pliante|murale/i, sub: 'tables-manger', place: 'center', weight: 20, prio: 2, group: 'Mobilier' },
  { id: 'commode', label: 'Commode', q: () => 'commode', type: /^commode/i, sub: 'commodes', place: 'wall', clear: 60, weight: 15, prio: 3, group: 'Rangement' },
  { id: 'bibliotheque', label: 'Bibliothèque', q: () => 'bibliothèque', type: /^bibliothèque|^étagère$/i, exclude: /murale|élément|porte|tablette|boîte|angle|supplémentaire/i, sub: 'bibliotheques', place: 'wall', clear: 50, minW: 40, weight: 12, prio: 3, group: 'Rangement' },
  { id: 'meuble-tv', label: 'Meuble TV', q: () => 'banc tv', type: /banc tv|meuble tv/i, exclude: /combinaison murale|élément/i, sub: 'meubles-tv', place: 'wall', clear: 60, weight: 12, prio: 3, group: 'Rangement' },
  { id: 'chevet', label: 'Table de chevet', q: () => 'table de chevet', type: /chevet/i, exclude: /lampe|murale/i, sub: 'chevets', place: 'beside', host: ['lit'], weight: 6, prio: 1.5, group: 'Mobilier' },
  { id: 'chaise-bureau', label: 'Chaise de bureau', q: () => 'chaise de bureau', type: /chaise de bureau|fauteuil de bureau|chaise pivotante|chaise de travail/i, exclude: /tapis|housse|gaming/i, sub: 'chaises', place: 'with', host: ['bureau'], weight: 8, prio: 2.5, group: 'Mobilier' },
  { id: 'chaises', label: 'Chaises', q: () => 'chaise', type: /^chaise$/i, sub: 'chaises', place: 'around', host: ['table'], weight: 12, prio: 2.5, group: 'Mobilier' },
  { id: 'fauteuil', label: 'Fauteuil', q: () => 'fauteuil', type: /^fauteuil$/i, exclude: /bureau|enfant|housse/i, sub: 'fauteuils', place: 'corner', weight: 12, prio: 5, group: 'Mobilier' },
  { id: 'table-basse', label: 'Table basse', q: () => 'table basse', type: /^table basse/i, exclude: /plateau|gigogne/i, sub: 'tables-basses', place: 'free', weight: 6, prio: 5, group: 'Mobilier' },
  { id: 'tapis', label: 'Tapis', q: () => 'tapis', type: /^tapis/i, exclude: /bain|souris|yoga|porte|entrée|enfant|cuisine|antidérapant|protection|chaise/i, sub: 'tapis', place: 'rug', weight: 6, prio: 6, group: 'Déco' },
  { id: 'lampadaire', label: 'Lampadaire', q: () => 'lampadaire', type: /^lampadaire/i, exclude: /ampoule|abat-jour|pied seul/i, sub: 'luminaires', place: 'corner', weight: 4, prio: 6, group: 'Lumière' },
  { id: 'lampe', label: 'Lampe à poser', q: () => 'lampe de table', type: /^lampe( de table| de bureau| de chevet)?$/i, exclude: /ampoule|abat-jour|murale|pince/i, sub: 'lampes', place: 'on', host: ['chevet', 'bureau', 'commode'], weight: 4, prio: 7, group: 'Lumière' },
  { id: 'suspension', label: 'Suspension', q: () => 'suspension', type: /^suspension/i, exclude: /cordon|douille|ampoule|abat-jour seul|rail|crochet/i, sub: 'suspensions', place: 'ceiling', weight: 5, prio: 7, group: 'Lumière' },
  { id: 'miroir', label: 'Miroir', q: () => 'miroir', type: /^miroir$/i, exclude: /pied|psyché|armoire|vanité/i, sub: 'miroirs', place: 'mount', weight: 5, prio: 8, group: 'Déco' },
  { id: 'etagere-murale', label: 'Étagère murale', q: () => 'étagère murale', type: /^étagère murale/i, exclude: /angle|cube|support/i, sub: 'etageres', place: 'mount', weight: 4, prio: 8, group: 'Rangement' },
];
export const needById = (id: string) => NEEDS.find((n) => n.id === id);
export const DEFAULT_NEEDS: Record<RoomKind, string[]> = {
  chambre: ['lit', 'chevet', 'commode', 'tapis', 'lampe', 'miroir'],
  salon: ['canape', 'table-basse', 'meuble-tv', 'tapis', 'lampadaire', 'bibliotheque'],
  bureau: ['bureau', 'chaise-bureau', 'bibliotheque', 'lampe', 'etagere-murale'],
  'salle-a-manger': ['table', 'chaises', 'suspension'],
  enfant: ['lit', 'commode', 'bureau', 'chaise-bureau', 'tapis', 'etagere-murale'],
};
export const defaultBrief = (room: RoomKind = 'chambre'): Brief => ({ room, budget: 800, style: 'scandinave', colors: [], needs: [...DEFAULT_NEEDS[room]], bed: room === 'enfant' ? 90 : 140, seats: 4, clearance: 60 });

// ── Score d'un produit (transparent : chaque point gagné est expliqué) ─────
export interface Candidate { hit: IkeaHit; score: number; reasons: string[] }
export function colorWords(b: Brief): string[] {
  const own = b.colors.flatMap((c) => COLOR_CHOICES.find((x) => x.id === c)?.words ?? []);
  return own.length ? own : STYLES.find((s) => s.id === b.style)?.words ?? [];
}
/** Nombres de la référence de taille IKEA (« 140x60 cm », « 70x50x75 cm ») : simple indication avant lecture de la fiche. */
export function parseMeasure(t: string): number[] { const m = t.match(/^\s*(\d+(?:[.,]\d+)?)(?:\s*x\s*(\d+(?:[.,]\d+)?))?(?:\s*x\s*(\d+(?:[.,]\d+)?))?\s*cm/i); return m ? [m[1], m[2], m[3]].filter(Boolean).map((x) => parseFloat(x!.replace(',', '.'))) : []; }

export function candidatesFor(need: Need, hits: IkeaHit[], b: Brief, floorArea?: number): Candidate[] {
  const words = colorWords(b); const seen = new Set<string>();
  const env = (b.budget * need.weight) / Math.max(1, b.needs.reduce((s, id) => s + (needById(id)?.weight ?? 0), 0));
  const out: Candidate[] = [];
  for (const h of hits) {
    if (seen.has(h.url) || h.price == null || h.price <= 0) continue;
    if (!need.type.test(h.typeName) || need.exclude?.test(`${h.typeName} ${h.name}`)) continue;
    if (need.measure && !need.measure(b).test(h.measure)) continue;
    if (b.room !== 'enfant' && /enfant|junior/i.test(`${h.typeName} ${h.name}`)) continue;
    const mm = parseMeasure(h.measure);
    if (need.minW && mm.length && mm[0] < need.minW) continue;
    seen.add(h.url);
    const reasons: string[] = []; let score = 0;
    const col = h.color.toLowerCase(); const w = words.find((x) => col.includes(x));
    if (w) { score += 2; reasons.push(`Couleur « ${h.color} » dans ton style`); }
    if (h.rating && h.ratingCount) { const r = (h.rating / 5) * Math.min(1, h.ratingCount / 40); score += r; if (h.rating >= 4.3 && h.ratingCount >= 20) reasons.push(`Bien noté : ${h.rating.toFixed(1)}/5 (${h.ratingCount} avis)`); }
    const qty = need.id === 'chaises' ? b.seats : 1;
    const ratio = (h.price * qty) / Math.max(1, env);
    score += ratio <= 1 ? 1.5 : Math.max(0, 1.5 - (ratio - 1) * 1.5);
    if (ratio <= 1) reasons.push(`Dans l'enveloppe prévue (≈ ${Math.round(env)} €)`);
    if (need.id === 'tapis' && floorArea && mm.length >= 2) { // un tapis à l'échelle de la pièce : environ 30 % du sol
      const fit = 1 - Math.min(1, Math.abs(Math.log((mm[0] * mm[1]) / (floorArea * 0.3))));
      score += 2 * fit; if (fit > 0.6) reasons.push(`Taille adaptée à la pièce (${h.measure})`);
    }
    out.push({ hit: h, score, reasons });
  }
  return out.sort((a, b2) => b2.score - a.score);
}

// ── Cotes vérifiées sur la fiche du fabricant ──────────────────────────────
export interface Verified { w: number; d: number; h: number; round: boolean; note?: string; price: number | null; src: 'fiche' | 'jsonld' }
/** Cotes utilisables seulement si elles viennent de données structurées du fabricant et sont complètes. */
export function verifiedDims(p: { w?: number; d?: number; h?: number; diameter?: number; price?: number; dimsNote?: string; sources: { dims?: string } }): Verified | null {
  if (p.sources.dims !== 'fiche' && p.sources.dims !== 'jsonld') return null;
  const w = p.w ?? p.diameter, d = p.d ?? p.diameter, h = p.h;
  if (!w || !d || !h || w <= 0 || d <= 0 || h <= 0) return null;
  return { w, d, h, round: !p.w && !!p.diameter, note: p.dimsNote, price: p.price ?? null, src: p.sources.dims };
}

// ── Placement ──────────────────────────────────────────────────────────────
export interface Pose { x: number; z: number; y: number; rotY: number; mount?: { wall: string; u: number; v: number }; wall?: string; note: string }
export interface PlanLine { need: Need; cand: Candidate; dims: Verified; qty: number; unit: number; total: number; poses: Pose[]; notes: string[] }
export interface Unmet { need: Need; reason: 'aucun' | 'cotes' | 'place' | 'budget' | 'hote'; text: string }
export interface Plan { lines: PlanLine[]; unmet: Unmet[]; total: number; budget: number; placed: Item[] }

const rad = (deg: number) => (deg * Math.PI) / 180;
const isSolid = (i: Item) => !i.mount && !i.hidden && i.type !== 'rug' && i.type !== 'rail' && i.y < 1;

interface Ctx { room: Room; solids: Rect[]; reserved: { r: Rect; owner: string }[]; tops: { r: Rect; top: number; owner: string; rot: number }[]; mounts: { wall: string; u0: number; u1: number; v0: number; v1: number }[]; hosts: Record<string, { pose: Pose; w: number; d: number; h: number; wall?: string; u?: number }[]> }

function rectAt(x: number, z: number, w: number, d: number, rotY: number): Rect { return { cx: x, cz: z, hw: w / 2, hd: d / 2, rot: rad(rotY) }; }
function freeOf(ctx: Ctx, r: Rect, allow?: string) {
  if (ctx.solids.some((s) => rectsOverlap(r, s))) return false;
  return !ctx.reserved.some((z) => z.owner !== allow && rectsOverlap(r, z.r));
}
/** Zones de passage des portes (débattement d'un battant de la largeur de la porte). */
function doorZones(room: Room): Rect[] {
  const walls = roomWalls(room);
  return room.openings.filter((o) => o.kind === 'door').flatMap((o) => {
    const w = walls.find((x) => x.id === o.wall); if (!w) return [];
    const c = o.u + o.w / 2;
    return [{ cx: w.p0[0] + w.d[0] * c + w.n[0] * o.w / 2, cz: w.p0[1] + w.d[1] * c + w.n[1] * o.w / 2, hw: o.w / 2 + 5, hd: o.w / 2, rot: w.rot }];
  });
}
function makeCtx(room: Room): Ctx {
  const ctx: Ctx = { room, solids: room.items.filter(isSolid).map((i) => itemRect(room, i)), reserved: doorZones(room).map((r) => ({ r, owner: 'porte' })), tops: [], mounts: [], hosts: {} };
  for (const i of room.items) if (i.mount && !i.hidden) ctx.mounts.push({ wall: i.mount.wall, u0: i.mount.u - i.w / 2, u1: i.mount.u + i.w / 2, v0: i.mount.v - i.h / 2, v1: i.mount.v + i.h / 2 });
  // meubles déjà présents pouvant servir d'appui (lit existant → chevets ; bureau existant → chaise, lampe)
  const host = (id: string, it: Item) => (ctx.hosts[id] ??= []).push({ pose: { x: it.x, z: it.z, y: it.y, rotY: it.rotY, note: 'existant' }, w: it.w, d: it.d, h: it.h });
  for (const it of room.items.filter(isSolid)) {
    if (it.type === 'bed') host('lit', it);
    if (it.type === 'desk') host('bureau', it);
    if (it.type === 'table' && it.h >= 65) host('table', it);
    if ((it.type === 'dresser' || it.type === 'desk') && it.h <= 120) ctx.tops.push({ r: itemRect(room, it), top: it.y + it.h, owner: it.type === 'desk' ? 'bureau' : 'commode', rot: it.rotY });
  }
  return ctx;
}
function wallsOf(room: Room) { return roomWalls(room).filter((w) => w.len > 20); }

/** Le meuble adossé ne masque pas une fenêtre, un radiateur ou une porte, ni un objet fixé au mur. */
function wallClear(ctx: Ctx, wall: string, u0: number, u1: number, top: number) {
  for (const o of ctx.room.openings) {
    if (o.wall !== wall || u1 <= o.u + 1 || u0 >= o.u + o.w - 1) continue;
    if (o.kind === 'door' || o.kind === 'radiator') return false;
    if (o.kind === 'window' && top > o.v - 2) return false;
  }
  return !ctx.mounts.some((m) => m.wall === wall && u1 > m.u0 && u0 < m.u1 && top > m.v0);
}

function placeWall(ctx: Ctx, need: Need, w: number, d: number, h: number, clear: number): Pose | null {
  const room = ctx.room; if (h > room.height) return null;
  let best: { p: Pose; s: number; r: Rect; c: Rect | null } | null = null;
  for (const wl of wallsOf(room)) {
    if (wl.len < w + 1) continue;
    const hasWin = room.openings.some((o) => o.wall === wl.id && o.kind === 'window');
    for (let u = w / 2 + 0.5; u <= wl.len - w / 2 - 0.5 + 1e-6; u += 5) {
      const x = wl.p0[0] + wl.d[0] * u + wl.n[0] * (d / 2 + 0.5), z = wl.p0[1] + wl.d[1] * u + wl.n[1] * (d / 2 + 0.5);
      const rotY = (wl.rot * 180) / Math.PI; const r = rectAt(x, z, w, d, rotY);
      if (!rectInsideRoom(room, r) || !freeOf(ctx, r)) continue;
      if (!wallClear(ctx, wl.id, u - w / 2, u + w / 2, h)) continue;
      let c: Rect | null = null;
      if (clear > 0) {
        const off = d / 2 + 0.5 + d / 2 + clear / 2;
        c = rectAt(wl.p0[0] + wl.d[0] * u + wl.n[0] * off, wl.p0[1] + wl.d[1] * u + wl.n[1] * off, w, clear, rotY);
        if (!rectInsideRoom(room, c) || ctx.solids.some((s) => rectsOverlap(c!, s)) || ctx.reserved.some((z) => z.owner === 'porte' && rectsOverlap(c!, z.r))) continue;
      }
      // préférences : lit / canapé / meuble TV centrés sur un long mur ; bureau près d'une fenêtre ; rangements dans un angle
      let s: number;
      if (need.id === 'lit' || need.id === 'canape' || need.id === 'meuble-tv') s = Math.abs(u - wl.len / 2) - wl.len * 0.3;
      else if (need.id === 'bureau') s = (hasWin ? -200 : 0) + Math.min(u - w / 2, wl.len - u - w / 2);
      else s = Math.min(u - w / 2, wl.len - u - w / 2);
      if (!best || s < best.s) best = { p: { x, z, y: 0, rotY, wall: wl.id, note: `contre le ${wl.label.replace('Mur', 'mur')}${clear ? `, ${clear} cm dégagés devant` : ''}` }, s, r, c };
    }
  }
  if (!best) return null;
  ctx.solids.push(best.r); if (best.c) ctx.reserved.push({ r: best.c, owner: need.id });
  const wl = wallsOf(room).find((x) => x.id === best!.p.wall)!;
  const u = (best.p.x - wl.n[0] * (d / 2 + 0.5) - wl.p0[0]) * wl.d[0] + (best.p.z - wl.n[1] * (d / 2 + 0.5) - wl.p0[1]) * wl.d[1];
  (ctx.hosts[need.id] ??= []).push({ pose: best.p, w, d, h, wall: wl.id, u });
  if ((need.id === 'bureau' || need.id === 'commode') && h <= 120) ctx.tops.push({ r: best.r, top: h, owner: need.id, rot: best.p.rotY });
  return best.p;
}

/** Recherche sur une grille (10 cm, deux orientations) : au centre, ou dans un angle. */
function placeGrid(ctx: Ctx, need: Need, w: number, d: number, h: number, mode: 'center' | 'corner' | 'free' | 'rug', ring = 0): Pose | null {
  const room = ctx.room; if (h > room.height) return null;
  const xs = room.outline.map((v) => v.x), zs = room.outline.map((v) => v.z);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  let best: { p: Pose; s: number; r: Rect; ring: Rect | null } | null = null;
  for (const rotY of [0, 90]) {
    const e = halfExtent(w / 2, d / 2, rad(rotY));
    for (let x = x0 + e.ex + 1; x <= x1 - e.ex - 1; x += 10) for (let z = z0 + e.ez + 1; z <= z1 - e.ez - 1; z += 10) {
      const r = rectAt(x, z, w, d, rotY);
      if (!rectInsideRoom(room, r)) continue;
      if (mode !== 'rug' && !freeOf(ctx, r)) continue;
      if (mode === 'rug' && ctx.reserved.some((zz) => zz.owner === 'porte' && rectsOverlap(r, zz.r))) continue;
      let rr: Rect | null = null;
      if (ring) { rr = { ...r, hw: r.hw + ring, hd: r.hd + ring }; if (!rectInsideRoom(room, rr) || ctx.solids.some((s) => rectsOverlap(rr!, s))) continue; }
      let s = Math.hypot(x - cx, z - cz);
      if (mode === 'corner') s = Math.min(...room.outline.map((v) => Math.hypot(x - v.x, z - v.z))) + distToOutline(room, x, z) * 0.5;
      if (mode === 'free') s = Math.hypot(x - cx, z - cz) * 0.6 + (ctx.hosts['canape']?.length ? Math.hypot(x - ctx.hosts['canape'][0].pose.x, z - ctx.hosts['canape'][0].pose.z) : 0);
      if (!best || s < best.s - 1e-6) best = { p: { x, z, y: 0, rotY, note: mode === 'corner' ? 'dans un angle libre' : mode === 'rug' ? 'au sol, sans gêner les portes' : 'au centre de l’espace libre' }, s, r, ring: rr };
    }
  }
  if (!best) return null;
  if (mode !== 'rug') ctx.solids.push(best.r);
  if (best.ring) ctx.reserved.push({ r: best.ring, owner: need.id });
  (ctx.hosts[need.id] ??= []).push({ pose: best.p, w, d, h });
  return best.p;
}

function placeBeside(ctx: Ctx, need: Need, w: number, d: number, h: number, qty: number): Pose[] {
  const host = ctx.hosts['lit']?.[0]; if (!host) return [];
  const room = ctx.room; const out: Pose[] = [];
  const rot = rad(host.pose.rotY);
  // axe « le long du mur » du lit (largeur) et axe vers la pièce (profondeur), dans le repère de l'objet
  const ax = [Math.cos(rot), -Math.sin(rot)], az = [Math.sin(rot), Math.cos(rot)];
  const back = [host.pose.x - az[0] * host.d / 2, host.pose.z - az[1] * host.d / 2]; // milieu du côté adossé
  for (const side of [-1, 1]) {
    if (out.length >= qty) break;
    const off = side * (host.w / 2 + w / 2 + 3);
    const x = back[0] + ax[0] * off + az[0] * (d / 2 + 0.5), z = back[1] + ax[1] * off + az[1] * (d / 2 + 0.5);
    const r = rectAt(x, z, w, d, host.pose.rotY);
    if (!rectInsideRoom(room, r) || !freeOf(ctx, r) || h > room.height) continue;
    if (host.wall && host.u != null && !wallClear(ctx, host.wall, host.u + off - w / 2, host.u + off + w / 2, h)) continue;
    ctx.solids.push(r); const p: Pose = { x, z, y: 0, rotY: host.pose.rotY, note: `à ${side < 0 ? 'gauche' : 'droite'} du lit` }; out.push(p);
    ctx.tops.push({ r, top: h, owner: 'chevet', rot: host.pose.rotY });
  }
  return out;
}

function placeWith(ctx: Ctx, w: number, d: number, h: number): Pose | null {
  const host = ctx.hosts['bureau']?.[0]; if (!host) return null;
  const rot = rad(host.pose.rotY); const az = [Math.sin(rot), Math.cos(rot)];
  const k = host.d / 2 + d / 2 - 12; // chaise légèrement glissée sous le plateau
  const x = host.pose.x + az[0] * k, z = host.pose.z + az[1] * k;
  const r = rectAt(x, z, w, d, host.pose.rotY + 180);
  if (!rectInsideRoom(ctx.room, r) || h > ctx.room.height) return null;
  const hostR = rectAt(host.pose.x, host.pose.z, host.w, host.d, host.pose.rotY);
  if (ctx.solids.some((s) => !sameRect(s, hostR) && rectsOverlap(r, s))) return null;
  if (ctx.reserved.some((zz) => zz.owner !== 'bureau' && rectsOverlap(r, zz.r))) return null;
  ctx.solids.push(r); return { x, z, y: 0, rotY: host.pose.rotY + 180, note: 'devant le bureau' };
}
const sameRect = (a: Rect, b: Rect) => Math.abs(a.cx - b.cx) < 0.5 && Math.abs(a.cz - b.cz) < 0.5 && Math.abs(a.hw - b.hw) < 0.5 && Math.abs(a.hd - b.hd) < 0.5;

function placeAround(ctx: Ctx, w: number, d: number, h: number, qty: number): Pose[] {
  const host = ctx.hosts['table']?.[0]; if (!host) return [];
  const rot = rad(host.pose.rotY); const ax = [Math.cos(rot), -Math.sin(rot)], az = [Math.sin(rot), Math.cos(rot)];
  const hostR = rectAt(host.pose.x, host.pose.z, host.w, host.d, host.pose.rotY);
  const slots: { x: number; z: number; rotY: number }[] = [];
  const perSide = Math.max(1, Math.floor((host.w + 10) / (w + 8)));
  for (const side of [1, -1]) for (let i = 0; i < perSide; i++) {
    const t = (i + 0.5) / perSide - 0.5, k = host.d / 2 + d / 2 - 15;
    slots.push({ x: host.pose.x + ax[0] * t * host.w + az[0] * k * side, z: host.pose.z + ax[1] * t * host.w + az[1] * k * side, rotY: host.pose.rotY + (side > 0 ? 180 : 0) });
  }
  if (host.d >= w + 8) for (const side of [1, -1]) { const k = host.w / 2 + d / 2 - 15; slots.push({ x: host.pose.x + ax[0] * k * side, z: host.pose.z + ax[1] * k * side, rotY: host.pose.rotY + (side > 0 ? 90 : -90) }); }
  const out: Pose[] = [];
  for (const s of slots) {
    if (out.length >= qty) break;
    const r = rectAt(s.x, s.z, w, d, s.rotY);
    if (!rectInsideRoom(ctx.room, r) || h > ctx.room.height) continue;
    if (ctx.solids.some((x) => !sameRect(x, hostR) && rectsOverlap(r, x))) continue;
    if (ctx.reserved.some((zz) => zz.owner !== 'table' && rectsOverlap(r, zz.r))) continue;
    ctx.solids.push(r); out.push({ ...s, y: 0, note: 'autour de la table' });
  }
  return out;
}

function placeOn(ctx: Ctx, need: Need, w: number, d: number, h: number): Pose | null {
  for (const id of need.host ?? []) for (const t of ctx.tops.filter((x) => x.owner === id)) {
    if (w > t.r.hw * 2 + 0.5 || d > t.r.hd * 2 + 0.5 || t.top + h > ctx.room.height) continue;
    // sur un bureau ou une commode : dans un angle arrière du plateau ; sur un chevet : au centre
    const k = id === 'chevet' ? [0, 0] : [-(t.r.hw - w / 2 - 3), -(t.r.hd - d / 2 - 3)];
    const c = Math.cos(t.r.rot), sn = Math.sin(t.r.rot);
    const p: Pose = { x: t.r.cx + k[0] * c + k[1] * sn, z: t.r.cz - k[0] * sn + k[1] * c, y: t.top, rotY: t.rot, note: `posée sur ${id === 'chevet' ? 'la table de chevet' : id === 'bureau' ? 'le bureau' : 'la commode'}` };
    ctx.tops.splice(ctx.tops.indexOf(t), 1); return p;
  }
  return null;
}

function placeMount(ctx: Ctx, w: number, d: number, h: number): Pose | null {
  const room = ctx.room;
  const v = Math.min(Math.max(150, h / 2 + 60), room.height - h / 2 - 5);
  if (v - h / 2 < 0 || d > 60) return null;
  let best: { p: Pose; s: number } | null = null;
  for (const wl of wallsOf(room)) for (let u = w / 2 + 2; u <= wl.len - w / 2 - 2 + 1e-6; u += 5) {
    const u0 = u - w / 2, u1 = u + w / 2, v0 = v - h / 2, v1 = v + h / 2;
    if (room.openings.some((o) => o.wall === wl.id && u1 > o.u && u0 < o.u + o.w && v1 > o.v && v0 < o.v + o.h)) continue;
    if (ctx.mounts.some((m) => m.wall === wl.id && u1 > m.u0 - 5 && u0 < m.u1 + 5 && v1 > m.v0 && v0 < m.v1)) continue;
    // pas derrière un meuble plus haut que le bas de l'objet
    const tooTall = [...ctx.solids].some((s) => {
      const pts = corners(s).map(([x, z]) => ({ t: (x - wl.p0[0]) * wl.d[0] + (z - wl.p0[1]) * wl.d[1], n: (x - wl.p0[0]) * wl.n[0] + (z - wl.p0[1]) * wl.n[1] }));
      const near = Math.min(...pts.map((p) => p.n)) < d + 5; if (!near) return false;
      const t0 = Math.min(...pts.map((p) => p.t)), t1 = Math.max(...pts.map((p) => p.t)); if (u1 <= t0 || u0 >= t1) return false;
      return true;
    });
    if (tooTall && v0 < 95) continue;
    const x = wl.p0[0] + wl.d[0] * u, z = wl.p0[1] + wl.d[1] * u;
    if (!pointInPolygon(x + wl.n[0] * 2, z + wl.n[1] * 2, room.outline)) continue;
    const s = Math.abs(u - wl.len / 2) + (tooTall ? 30 : 0);
    if (!best || s < best.s) best = { p: { x, z, y: v - h / 2, rotY: (wl.rot * 180) / Math.PI, mount: { wall: wl.id, u, v }, note: `fixé au ${wl.label.replace('Mur', 'mur')}, centre à ${Math.round(v)} cm du sol` }, s };
  }
  if (!best) return null;
  const m = best.p.mount!; ctx.mounts.push({ wall: m.wall, u0: m.u - w / 2, u1: m.u + w / 2, v0: m.v - h / 2, v1: m.v + h / 2 });
  return best.p;
}

function placeCeiling(ctx: Ctx, h: number): Pose | null {
  const room = ctx.room; if (room.height - h < 200) return null; // garder 2 m de passage sous la suspension
  const t = ctx.hosts['table']?.[0]?.pose;
  const xs = room.outline.map((v) => v.x), zs = room.outline.map((v) => v.z);
  const x = t?.x ?? (Math.min(...xs) + Math.max(...xs)) / 2, z = t?.z ?? (Math.min(...zs) + Math.max(...zs)) / 2;
  if (!pointInPolygon(x, z, room.outline)) return null;
  return { x, z, y: room.height - h, rotY: 0, note: t ? 'au-dessus de la table' : 'au centre du plafond' };
}

function placeNeed(ctx: Ctx, need: Need, v: Verified, qty: number, b: Brief): Pose[] {
  const clear = need.clear ? Math.max(need.clear, b.clearance) : 0;
  switch (need.place) {
    case 'wall': { const p = placeWall(ctx, need, v.w, v.d, v.h, clear); return p ? [p] : []; }
    case 'center': { const p = placeGrid(ctx, need, v.w, v.d, v.h, 'center', need.id === 'table' ? 70 : 0); return p ? [p] : []; }
    case 'free': { const p = placeGrid(ctx, need, v.w, v.d, v.h, 'free'); return p ? [p] : []; }
    case 'corner': { const p = placeGrid(ctx, need, v.w, v.d, v.h, 'corner'); return p ? [p] : []; }
    case 'rug': { const p = placeGrid(ctx, need, v.w, v.d, v.h, 'rug'); return p ? [p] : []; }
    case 'beside': return placeBeside(ctx, need, v.w, v.d, v.h, qty);
    case 'with': { const p = placeWith(ctx, v.w, v.d, v.h); return p ? [p] : []; }
    case 'around': return placeAround(ctx, v.w, v.d, v.h, qty);
    case 'on': { const p = placeOn(ctx, need, v.w, v.d, v.h); return p ? [p] : []; }
    case 'mount': { const p = placeMount(ctx, v.w, v.d, v.h); return p ? [p] : []; }
    case 'ceiling': { const p = placeCeiling(ctx, v.h); return p ? [p] : []; }
  }
}
const qtyFor = (need: Need, b: Brief) => (need.id === 'chaises' ? b.seats : need.id === 'chevet' ? (b.bed >= 140 ? 2 : 1) : 1);
const snapshot = (c: Ctx): Ctx => ({ room: c.room, solids: [...c.solids], reserved: [...c.reserved], tops: [...c.tops], mounts: [...c.mounts], hosts: Object.fromEntries(Object.entries(c.hosts).map(([k, v]) => [k, [...v]])) });

/**
 * Construit la proposition. `verified(url)` : cotes lues sur la fiche (null = cotes non exploitables, undefined = pas encore lue).
 * Un produit n'est retenu que si ses cotes sont vérifiées, qu'il tient dans la pièce et que le budget le permet.
 */
export function planLayout(room: Room, b: Brief, cands: Record<string, Candidate[]>, verified: (url: string) => Verified | null | undefined, forced: Record<string, string> = {}): Plan {
  const ctx = makeCtx(room);
  const needs = b.needs.map(needById).filter((n): n is Need => !!n).sort((a, c) => a.prio - c.prio);
  const lines: PlanLine[] = []; const unmet: Unmet[] = []; let total = 0;
  const minCost = (n: Need) => { const ps = (cands[n.id] ?? []).map((c) => c.hit.price ?? Infinity); return ps.length ? Math.min(...ps) * qtyFor(n, b) : 0; };
  for (let i = 0; i < needs.length; i++) {
    const need = needs[i]; const qty = qtyFor(need, b); const list = cands[need.id] ?? [];
    if (!list.length) { unmet.push({ need, reason: 'aucun', text: 'Aucun produit correspondant trouvé dans le catalogue IKEA.' }); continue; }
    if (need.host && !need.host.some((h) => ctx.hosts[h]?.length || ctx.tops.some((t) => t.owner === h))) { unmet.push({ need, reason: 'hote', text: `Dépend de : ${need.host.map((h) => needById(h)?.label.toLowerCase()).join(' ou ')} (absent de la pièce et de la proposition).` }); continue; }
    const reserve = needs.slice(i + 1).reduce((s, n) => s + (Number.isFinite(minCost(n)) ? minCost(n) : 0), 0);
    let chosen: PlanLine | null = null; let sawDims = false, sawFit = false, cheapestFit: number | null = null;
    const tryCand = (c: Candidate, limit: number): PlanLine | null => {
      const v = verified(c.hit.url); if (!v) return null; sawDims = true;
      if (need.minW && v.w < need.minW) return null; // trop étroit pour l'usage (ex. bibliothèque de 20 cm)
      const unit = c.hit.price ?? v.price ?? 0;
      const trial = snapshot(ctx); const poses = placeNeed(trial, need, v, qty, b);
      if (!poses.length) return null; sawFit = true;
      const cost = unit * poses.length; if (cheapestFit == null || cost < cheapestFit) cheapestFit = cost;
      if (total + cost > limit + 1e-6) return null;
      Object.assign(ctx, trial);
      const notes: string[] = []; if (poses.length < qty) notes.push(`Seulement ${poses.length} sur ${qty} tiennent dans la pièce.`);
      if (v.note) notes.push(v.note);
      return { need, cand: c, dims: v, qty: poses.length, unit, total: cost, poses, notes };
    };
    const f = forced[need.id] ? list.find((c) => c.hit.url === forced[need.id]) : undefined;
    if (f) chosen = tryCand(f, b.budget); // choix de l'utilisateur : seulement s'il tient et reste dans le budget
    // 1) le mieux noté qui laisse de quoi financer les besoins suivants
    if (!chosen) for (const c of list) { chosen = tryCand(c, b.budget - reserve); if (chosen) break; }
    // 2) sinon le moins cher qui tient dans le budget restant
    if (!chosen) for (const c of [...list].sort((x, y) => (x.hit.price ?? 0) - (y.hit.price ?? 0))) { chosen = tryCand(c, b.budget); if (chosen) break; }
    if (chosen) { lines.push(chosen); total += chosen.total; continue; }
    if (!sawDims) unmet.push({ need, reason: 'cotes', text: 'Aucune fiche avec des cotes fabricant complètes : rien n’est proposé plutôt que d’inventer des dimensions.' });
    else if (!sawFit) unmet.push({ need, reason: 'place', text: 'Aucun des produits vérifiés ne tient dans la place restante (emprise, hauteur, portes, fenêtres, dégagements).' });
    else unmet.push({ need, reason: 'budget', text: `Hors budget : le moins cher qui tient coûte ${(cheapestFit as number | null)?.toFixed(2)} €, il reste ${(b.budget - total).toFixed(2)} €.` });
  }
  return { lines, unmet, total: Math.round(total * 100) / 100, budget: b.budget, placed: [] };
}

/** Vérifie une proposition : rien ne chevauche, rien ne sort de la pièce, rien ne dépasse le plafond. */
export function planItemsValid(room: Room, items: Item[]): string[] {
  const errs: string[] = []; const solids = [...room.items, ...items].filter(isSolid);
  for (const it of items) {
    if (it.mount) continue;
    if (!rectInsideRoom(room, itemRect(room, it))) errs.push(`${it.name} sort de la pièce`);
    if (it.y + it.h > room.height + 0.5) errs.push(`${it.name} dépasse le plafond`);
  }
  for (let a = 0; a < solids.length; a++) for (let c = a + 1; c < solids.length; c++) {
    if (!items.includes(solids[a]) && !items.includes(solids[c])) continue;
    const A = itemRect(room, solids[a]), B = itemRect(room, solids[c]);
    const chairPair = (x: Item, y: Item) => x.type === 'chair' && (y.type === 'desk' || y.type === 'table');
    if (rectsOverlap(A, B) && !chairPair(solids[a], solids[c]) && !chairPair(solids[c], solids[a])) errs.push(`${solids[a].name} chevauche ${solids[c].name}`);
  }
  return errs;
}

/** Liste de courses (CSV, séparateur « ; » pour Excel en français). */
export function shoppingCsv(plan: Plan, date = new Date()): string {
  const esc = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
  const rows = [['Besoin', 'Produit', 'Type', 'Référence', 'Quantité', 'Prix unitaire (€)', 'Total (€)', 'Cotes L × P × H (cm)', 'Lien']];
  for (const l of plan.lines) rows.push([l.need.label, l.cand.hit.name, l.cand.hit.typeName, l.cand.hit.itemNo, String(l.qty), l.unit.toFixed(2), l.total.toFixed(2), `${l.dims.w} × ${l.dims.d} × ${l.dims.h}`, l.cand.hit.url]);
  rows.push(['', '', '', '', '', 'Total', plan.total.toFixed(2), '', `Prix relevés sur ikea.com le ${date.toLocaleDateString('fr-FR')} — à vérifier avant achat`]);
  return '﻿' + rows.map((r) => r.map(esc).join(';')).join('\r\n');
}

/** Applique une position de la proposition à un objet de scène (cotes vérifiées de la fiche). */
export function applyPose(it: Item, pose: Pose, v: Verified): Item {
  it.w = v.w; it.d = v.d; it.h = v.h; it.x = pose.x; it.z = pose.z; it.y = pose.y; it.rotY = ((pose.rotY % 360) + 360) % 360;
  if (pose.mount) it.mount = { ...pose.mount }; else delete it.mount;
  delete it.dimsUnknown; return it;
}
/** Forme 3D générique par besoin (utile hors bibliothèque, ex. tests). */
export const NEED_SHAPE: Record<string, string> = { lit: 'bed', canape: 'sofa', armoire: 'wardrobe', bureau: 'desk', table: 'table', commode: 'dresser', bibliotheque: 'shelf', 'meuble-tv': 'tvstand', chevet: 'dresser', 'chaise-bureau': 'chair', chaises: 'chair', fauteuil: 'armchair', 'table-basse': 'coffeetable', tapis: 'rug', lampadaire: 'floorlamp', lampe: 'bedlamp', suspension: 'pendant', miroir: 'mirror', 'etagere-murale': 'wallshelf' };
