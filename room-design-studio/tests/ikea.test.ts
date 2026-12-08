// Assistant IKEA : lecture du catalogue, tableau des dimensions du fabricant, sélection qui tient dans la pièce.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { ikeaDims, extractProduct } from '../src/model/productExtract';
import { type Brief, type Candidate, type IkeaHit, type Verified, NEED_SHAPE, applyPose, candidatesFor, defaultBrief, needById, normalizeIkeaSearch, planItemsValid, planLayout, shoppingCsv, verifiedDims } from '../src/model/ikeaAssistant';
import { newRoom } from '../src/model/defaults';
import { roomWalls } from '../src/model/geometry';
import type { Item, Room } from '../src/model/types';

const search = JSON.parse(readFileSync(new URL('./fixtures/ikea-search-lit.json', import.meta.url), 'utf8'));

// Extraits réels de fiches ikea.com/fr (tableau « Dimensions »), précédés d'un tableau parasite d'un autre produit.
const decoy = `"images":[{"url":"https://www.ikea.com/es/eu/images/products/saljan-altzari__1137842_pe879765_s5.jpg"}],"measurements":[{"measure":"186 cm","name":"Luzera","type":"00001"},{"measure":"63.5 cm","name":"Sakonera","type":"00044"}]`;
const page = (slug: string, arr: string) => `<html>${decoy} ... "url":"https://www.ikea.com/fr/fr/images/products/${slug}__0751524_pe747070_s5.jpg","width":2000}],"measurements":${arr},"packaging":{"id":"measurements-packaging"}</html>`;
const NEIDEN = '[{"measure":"205 cm","name":"Longueur","type":"00001"},{"measure":"144 cm","name":"Largeur","type":"00047"},{"measure":"30 cm","name":"Hauteur pied de lit","type":"00109"},{"measure":"65 cm","name":"Hauteur tête de lit","type":"00110"},{"measure":"200 cm","name":"Longueur matelas","type":"00105"},{"measure":"140 cm","name":"Largeur matelas","type":"00104"}]';
const LAGKAPTEN = '[{"measure":"140 cm","name":"Longueur","type":"00001"},{"measure":"60 cm","name":"Largeur","type":"00047"},{"measure":"73 cm","name":"Hauteur","type":"00041"}]';
const LAUTERS = '[{"measure":"13 W","name":"Max.","type":"00402"},{"measure":"37 cm","name":"largeur abat-jour","type":"00201"},{"measure":"119 cm","name":"Haut. min.","type":"00040"},{"measure":"151 cm","name":"Hauteur max.","type":"00082"},{"measure":"62 cm","name":"Diamètre du pied","type":"00028"},{"measure":"3.5 m","name":"Longueur fil électrique","type":"00026"}]';
const LACK = '[{"measure":"110 cm","name":"Longueur","type":"00001"},{"measure":"26 cm","name":"Profondeur","type":"00044"},{"measure":"5 cm","name":"Epaisseur","type":"00035"},{"measure":"10 kg","name":"Charge max.","type":"00012"}]';
const STORKLINTA = '[{"measure":"50 cm","name":"Profondeur","type":"00044"},{"measure":"40 cm","name":"Profondeur tiroir (intérieur)","type":"00202"},{"measure":"75 cm","name":"Hauteur","type":"00041"},{"measure":"70 cm","name":"Largeur","type":"00047"}]';

describe('Tableau des dimensions IKEA', () => {
  it('lit : largeur × longueur hors tout (pas le matelas), hauteur de la tête de lit', () => {
    expect(ikeaDims(page('neiden-cadre-de-lit-pin', NEIDEN), 'https://www.ikea.com/fr/fr/p/neiden-cadre-de-lit-pin-70395239/')).toMatchObject({ w: 144, d: 205, h: 65 });
  });
  it('bureau : longueur 140 = largeur, « Largeur » 60 = profondeur', () => {
    expect(ikeaDims(page('lagkapten-alex-bureau-blanc', LAGKAPTEN), 'https://www.ikea.com/fr/fr/p/lagkapten-alex-bureau-blanc-s99431982/')).toMatchObject({ w: 140, d: 60, h: 73 });
  });
  it('commode : largeur, profondeur, hauteur', () => {
    expect(ikeaDims(page('storklinta-commode-3-tiroirs-blanc', STORKLINTA), 'https://www.ikea.com/fr/fr/p/storklinta-commode-3-tiroirs-blanc-30627533/')).toMatchObject({ w: 70, d: 50, h: 75 });
  });
  it('lampadaire : emprise = diamètre du pied, hauteur max signalée', () => {
    const r = ikeaDims(page('lauters-lampadaire-frene-blanc', LAUTERS), 'https://www.ikea.com/fr/fr/p/lauters-lampadaire-frene-blanc-30405042/')!;
    expect(r.diameter).toBe(62); expect(r.h).toBe(151); expect(r.note).toMatch(/maximale/);
  });
  it('étagère murale : longueur × profondeur × épaisseur', () => {
    expect(ikeaDims(page('lack-etagere-murale-blanc', LACK), 'https://www.ikea.com/fr/fr/p/lack-etagere-murale-blanc-90282180/')).toMatchObject({ w: 110, d: 26, h: 5 });
  });
  it('ignore le tableau d’un autre produit et les sites autres qu’IKEA', () => {
    expect(ikeaDims(`<html>${decoy}</html>`, 'https://www.ikea.com/fr/fr/p/neiden-cadre-de-lit-pin-70395239/')).toBeNull();
    expect(ikeaDims(page('neiden-cadre-de-lit-pin', NEIDEN), 'https://www.exemple.fr/p/neiden-cadre-de-lit-pin-70395239/')).toBeNull();
  });
  it('prioritaire sur le JSON-LD et marqué « fiche »', () => {
    const html = `<script type="application/ld+json">{"@type":"Product","name":"LAGKAPTEN","width":"60 cm","depth":"140 cm","height":"73 cm"}</script>` + page('lagkapten-alex-bureau-blanc', LAGKAPTEN);
    const p = extractProduct(html, 'https://www.ikea.com/fr/fr/p/lagkapten-alex-bureau-blanc-s99431982/');
    expect(p).toMatchObject({ w: 140, d: 60, h: 73 }); expect(p.sources.dims).toBe('fiche');
  });
});

describe('Recherche IKEA', () => {
  const hits = normalizeIkeaSearch(search);
  it('normalise les produits (nom, type, prix, lien ikea.com)', () => {
    expect(hits.length).toBe(8);
    for (const h of hits) { expect(h.url).toMatch(/^https:\/\/www\.ikea\.com\/fr\/fr\/p\//); expect(h.price).toBeGreaterThan(0); }
  });
  it('garde seulement les vrais cadres de lit à la bonne taille', () => {
    const b = { ...defaultBrief('chambre'), bed: 140 as const };
    const c = candidatesFor(needById('lit')!, hits, b);
    expect(c.length).toBeGreaterThanOrEqual(6);
    expect(c.every((x) => /lit/i.test(x.hit.typeName) && /140x200/.test(x.hit.measure))).toBe(true);
    expect(candidatesFor(needById('lit')!, hits, { ...b, bed: 160 })).toHaveLength(0);
  });
  it('couleurs du style expliquées', () => {
    const c = candidatesFor(needById('lit')!, hits, { ...defaultBrief('chambre'), colors: ['blanc'] });
    expect(c[0].hit.color).toMatch(/blanc/); expect(c[0].reasons.join(' ')).toMatch(/Couleur/);
  });
});

// ── Proposition dans une vraie pièce ──────────────────────────────────────
const hit = (id: string, typeName: string, price: number, color = 'blanc', measure = ''): IkeaHit => ({ id, itemNo: id, name: id.toUpperCase(), typeName, measure, price, currency: 'EUR', url: `https://www.ikea.com/fr/fr/p/${id}/`, image: '', color });
const V = (w: number, d: number, h: number): Verified => ({ w, d, h, round: false, price: null, src: 'fiche' });
const catalog: Record<string, [IkeaHit, Verified | null][]> = {
  lit: [[hit('lit-a', 'Cadre de lit', 179, 'blanc', '140x200 cm'), V(144, 205, 65)], [hit('lit-b', 'Cadre de lit', 69, 'pin', '140x200 cm'), V(144, 205, 65)]],
  chevet: [[hit('chevet-a', 'Table de chevet', 39), V(40, 39, 55)]],
  commode: [[hit('commode-a', 'Commode 3 tiroirs', 89.99), V(70, 50, 75)]],
  tapis: [[hit('tapis-a', 'Tapis, poils ras', 79.99), V(160, 230, 1)]],
  lampe: [[hit('lampe-a', 'Lampe de table', 19.99), V(20, 20, 40)]],
  miroir: [[hit('miroir-a', 'Miroir', 29.99), V(60, 3, 120)]],
};
function setup(room: Room, b: Brief, cat = catalog) {
  const cands: Record<string, Candidate[]> = {}; const ver = new Map<string, Verified | null>();
  for (const id of b.needs) { const n = needById(id)!; cands[id] = candidatesFor(n, (cat[id] ?? []).map(([h]) => h), b); for (const [h, v] of cat[id] ?? []) ver.set(h.url, v); }
  return { cands, ver: (u: string) => ver.get(u) };
}
function items(room: Room, plan: ReturnType<typeof planLayout>): Item[] {
  return plan.lines.flatMap((l) => l.poses.map((p, i) => applyPose({ id: `${l.need.id}-${i}`, type: NEED_SHAPE[l.need.id], name: l.need.label, w: 1, d: 1, h: 1, x: 0, y: 0, z: 0, rotY: 0, color: '#fff' }, p, l.dims)));
}
const bedroom = () => { const r = newRoom('Chambre', 300, 350, 250); r.openings.push({ id: 'd', kind: 'door', wall: 'N', u: 20, v: 0, w: 83, h: 204, measured: true }, { id: 'w', kind: 'window', wall: 'S', u: 100, v: 90, w: 100, h: 120, measured: true }); return r; };

describe('Proposition qui tient dans la pièce', () => {
  it('chambre 3,00 × 3,50 m : tout est placé, sans chevauchement ni sortie, dans le budget', () => {
    const room = bedroom(); const b: Brief = { ...defaultBrief('chambre'), budget: 600 };
    const { cands, ver } = setup(room, b); const plan = planLayout(room, b, cands, ver);
    expect(plan.unmet.map((u) => u.need.id)).toEqual([]);
    expect(plan.lines.map((l) => l.need.id)).toEqual(['lit', 'chevet', 'commode', 'tapis', 'lampe', 'miroir']);
    expect(plan.lines.find((l) => l.need.id === 'chevet')!.qty).toBe(2);
    expect(plan.total).toBeLessThanOrEqual(600);
    expect(planItemsValid(room, items(room, plan))).toEqual([]);
    const lamp = plan.lines.find((l) => l.need.id === 'lampe')!.poses[0]; expect(lamp.y).toBe(55); // posée sur un chevet
    const bed = plan.lines[0].poses[0]; expect(bed.wall).toBeDefined(); // tête de lit contre un mur
    expect(bed.wall).not.toBe('N'); // pas devant la porte
  });
  it('la commode ne masque pas la fenêtre si elle est plus haute que l’allège', () => {
    const room = bedroom(); const b: Brief = { ...defaultBrief('chambre'), needs: ['commode'], budget: 500 };
    const tall = { commode: [[hit('commode-h', 'Commode 6 tiroirs', 149), V(70, 50, 120)]] } as typeof catalog;
    const { cands, ver } = setup(room, b, tall); const p = planLayout(room, b, cands, ver).lines[0].poses[0];
    const win = room.openings[1]; const wl = roomWalls(room).find((w) => w.id === 'S')!;
    const u = (p.x - wl.p0[0]) * wl.d[0] + (p.z - wl.p0[1]) * wl.d[1];
    const dist = (p.x - wl.p0[0]) * wl.n[0] + (p.z - wl.p0[1]) * wl.n[1];
    const coversWindow = dist < 60 && u + 35 > win.u && u - 35 < win.u + win.w;
    expect(coversWindow).toBe(false);
    // une commode basse (75 cm < allège 90 cm) peut aller sous la fenêtre
    const low = { commode: [[hit('commode-b', 'Commode 2 tiroirs', 49), V(150, 50, 75)]] } as typeof catalog;
    const s2 = setup(room, b, low); expect(planLayout(room, b, s2.cands, s2.ver).lines).toHaveLength(1);
  });
  it('pièce trop petite : le lit n’est pas proposé (aucun meuble qui ne tient pas)', () => {
    const room = newRoom('Petite', 150, 180, 250); const b: Brief = { ...defaultBrief('chambre'), needs: ['lit', 'chevet'], budget: 1000 };
    const { cands, ver } = setup(room, b); const plan = planLayout(room, b, cands, ver);
    expect(plan.lines).toHaveLength(0);
    expect(plan.unmet.find((u) => u.need.id === 'lit')!.reason).toBe('place');
    expect(plan.unmet.find((u) => u.need.id === 'chevet')!.reason).toBe('hote');
  });
  it('budget serré : le moins cher qui tient, sinon « hors budget »', () => {
    const room = bedroom();
    const b1: Brief = { ...defaultBrief('chambre'), needs: ['lit'], budget: 100 };
    let s = setup(room, b1); expect(planLayout(room, b1, s.cands, s.ver).lines[0].cand.hit.id).toBe('lit-b');
    const b2: Brief = { ...b1, budget: 50 }; s = setup(room, b2);
    const p = planLayout(room, b2, s.cands, s.ver); expect(p.lines).toHaveLength(0); expect(p.unmet[0].reason).toBe('budget');
  });
  it('cotes non vérifiées : rien n’est inventé', () => {
    const room = bedroom(); const b: Brief = { ...defaultBrief('chambre'), needs: ['commode'] };
    const s = setup(room, b, { commode: [[hit('c', 'Commode', 50), null]] } as typeof catalog);
    expect(planLayout(room, b, s.cands, s.ver).unmet[0].reason).toBe('cotes');
    expect(verifiedDims({ w: 70, d: 50, h: 75, sources: { dims: 'texte' } })).toBeNull();
    expect(verifiedDims({ w: 70, d: 50, sources: { dims: 'fiche' } })).toBeNull();
    expect(verifiedDims({ diameter: 62, h: 151, sources: { dims: 'fiche' } })).toMatchObject({ w: 62, d: 62, h: 151, round: true });
  });
  it('les meubles existants sont conservés et contournés', () => {
    const room = bedroom(); room.items.push({ id: 'x', type: 'wardrobe', name: 'Armoire existante', w: 200, d: 60, h: 220, x: 200, z: 30, y: 0, rotY: 0, color: '#fff' });
    const b: Brief = { ...defaultBrief('chambre'), budget: 600 }; const s = setup(room, b); const plan = planLayout(room, b, s.cands, s.ver);
    expect(planItemsValid(room, items(room, plan))).toEqual([]);
  });
  it('choix forcé d’une alternative', () => {
    const room = bedroom(); const b: Brief = { ...defaultBrief('chambre'), needs: ['lit'], budget: 600, colors: ['blanc'] };
    const s = setup(room, b); expect(planLayout(room, b, s.cands, s.ver).lines[0].cand.hit.id).toBe('lit-a');
    expect(planLayout(room, b, s.cands, s.ver, { lit: 'https://www.ikea.com/fr/fr/p/lit-b/' }).lines[0].cand.hit.id).toBe('lit-b');
  });
  it('liste de courses CSV', () => {
    const room = bedroom(); const b: Brief = { ...defaultBrief('chambre'), budget: 600 }; const s = setup(room, b);
    const csv = shoppingCsv(planLayout(room, b, s.cands, s.ver), new Date('2026-12-08'));
    expect(csv).toMatch(/"Table de chevet";"CHEVET-A";"Table de chevet";"chevet-a";"2";"39.00";"78.00"/);
    expect(csv).toMatch(/08\/12\/2026/);
  });
});
