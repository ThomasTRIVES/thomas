// Bibliothèque universelle : taxonomie complète, formes 3D aux cotes, matériaux, filtres, ouvertures.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ROOMS, SPEC_SETS, SUB_CATS, TOP_CATS, kelvinToHex } from '../src/model/taxonomy';
import { emptyFilter, emptyMeta, filterObjects, genericObject, migrateObject, newObject, reprOf, SHAPES, allSubs, allTops } from '../src/model/library';
import { MATERIALS } from '../src/model/materials';

// Canvas 2D factice : certaines formes dessinent une petite texture (tableau, cadre).
beforeAll(() => {
  const ctx = new Proxy({}, { get: (_t, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => undefined), set: () => true });
  (globalThis as any).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, toDataURL: () => '' }) };
});

const ID = (s: string) => s;
describe('taxonomie', () => {
  it('toutes les catégories principales demandées sont présentes', () => {
    for (const id of ['mobilier', 'deco', 'collections', 'plantes', 'textiles', 'luminaires', 'equipements', 'architecture', 'exterieur', 'garage', 'quotidien']) expect(TOP_CATS.some((t) => t.id === id), id).toBe(true);
  });
  it('identifiants uniques, chaque sous-catégorie a une catégorie, une forme connue et un volume indicatif', () => {
    const ids = SUB_CATS.map((s) => s.id); expect(new Set(ids).size).toBe(ids.length);
    const shapes = new Set(SHAPES.map((s) => s.id));
    for (const s of SUB_CATS) {
      expect(TOP_CATS.some((t) => t.id === s.cat), s.id).toBe(true);
      expect(shapes.has(s.shape), `${s.id} → forme ${s.shape}`).toBe(true);
      expect(s.typical.every((v) => v > 0), s.id).toBe(true);
      if (s.spec) expect(SPEC_SETS[s.spec], s.spec).toBeTruthy();
      for (const r of s.rooms ?? []) expect(ROOMS.some((x) => x.id === r), r).toBe(true);
    }
    expect(SUB_CATS.length).toBeGreaterThan(250);
  });
  it('les sous-catégories historiques (v0.3) gardent leur identifiant', () => {
    for (const id of ['bureaux', 'tables-manger', 'tables-basses', 'chevets', 'chaises', 'fauteuils', 'canapes', 'lits', 'commodes', 'armoires', 'bibliotheques', 'etageres', 'meubles-tv', 'rangements', 'cadres', 'tableaux', 'miroirs', 'luminaires', 'lampes', 'suspensions', 'bougies', 'vases', 'sculptures', 'objets-deco', 'interieur', 'grandes', 'petites', 'suspendues', 'cactus', 'arbres', 'jardinieres', 'pots', 'tapis', 'rideaux', 'coussins', 'plaids', 'linge-lit', 'televisions', 'ordinateurs', 'ecrans', 'audio', 'electromenager', 'mobilier-jardin', 'tables-ext', 'chaises-ext', 'parasols', 'plantes-ext', 'eclairage-ext'].map(ID)) expect(SUB_CATS.some((s) => s.id === id), id).toBe(true);
  });
  it('un objet dont la sous-catégorie a changé de catégorie principale est rangé au bon endroit', () => {
    const m = emptyMeta(); const o = { ...newObject(m, 'suspensions'), cat: 'deco' };
    expect(migrateObject(o, m).cat).toBe('luminaires');
  });
  it('catégories personnalisées et renommage sans toucher au code', () => {
    const m = { ...emptyMeta(), customTops: [{ id: 'c-hand', label: 'Handball', icon: 'tag', custom: true }], customSubs: [{ id: 'c-hand-tout', label: 'Handball', cat: 'c-hand', shape: 'cube', mount: 'floor' as const, typical: [50, 50, 50] as [number, number, number], color: '#000', custom: true }], renamed: { canapes: 'Sofas' } };
    expect(allTops(m).some((t) => t.id === 'c-hand')).toBe(true);
    expect(allSubs(m).find((s) => s.id === 'canapes')!.label).toBe('Sofas');
  });
  it('les objets démo et le modèle générique sont clairement signalés (cotes indicatives)', () => {
    const g = genericObject(emptyMeta(), 'baignoires'); expect(g.dimSource).toBe('estime'); expect(g.name).toContain('modèle générique'); expect(g.w).toBe(170);
    const p = genericObject(emptyMeta(), 'poufs'); expect(p.diameter).toBe(45);
  });
});

describe('formes 3D (niveau 2) : chaque sous-catégorie se construit dans le volume de sa fiche', async () => {
  const { buildItem } = await import('../src/three/furniture');
  for (const s of SUB_CATS) it(`${s.id} (${s.shape})`, () => {
    const [w, d, h] = s.typical;
    const g = buildItem({ id: 'x', type: s.shape, name: s.label, w, d, h, x: 0, y: 0, z: 0, rotY: 0, color: s.color, light: { on: true, level: 1, color: '#ffffff' } }, { onTexture: () => undefined });
    const b = new THREE.Box3().setFromObject(g); const sz = b.getSize(new THREE.Vector3());
    expect(b.isEmpty()).toBe(false);
    const tol = (v: number) => v / 100 * 1.12 + 0.06; // marge : moulures de cadre, ombres de poignées…
    expect(sz.x, 'largeur').toBeLessThanOrEqual(tol(w)); expect(sz.y, 'hauteur').toBeLessThanOrEqual(tol(h)); expect(sz.z, 'profondeur').toBeLessThanOrEqual(tol(d));
    const big = Math.max(w, d, h) / 100; expect(Math.max(sz.x, sz.y, sz.z), 'pas écrasé').toBeGreaterThan(big * 0.55);
    let ok = true; g.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && m.geometry.attributes.position.array.some((v: number) => !isFinite(v))) ok = false; }); expect(ok, 'géométrie valide').toBe(true);
  });
  it('niveau 1 : volume simple = boîte exacte', () => {
    const g = buildItem({ id: 'x', type: 'bathtub', name: 'b', w: 170, d: 75, h: 58, x: 0, y: 0, z: 0, rotY: 0, color: '#fff', repr: 'simple' }, { onTexture: () => undefined });
    const sz = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()); expect(sz.x).toBeCloseTo(1.7, 3); expect(sz.y).toBeCloseTo(0.58, 3); expect(sz.z).toBeCloseTo(0.75, 3);
  });
});

describe('matériaux, recherche, niveaux', () => {
  it('bibliothèque de matériaux : bois, métaux, pierres, béton, verre, céramique, tissus, cuir, rotin, bambou, plastiques, peintures', () => {
    for (const id of ['chene', 'noyer', 'pin', 'hetre', 'acier', 'aluminium', 'laiton', 'cuivre', 'marbre-blanc', 'granit', 'travertin', 'beton-cire', 'verre-clair', 'ceramique-blanche', 'lin', 'cuir-cognac', 'velours', 'rotin', 'bambou', 'plastique-blanc', 'peinture-blanche', 'enduit-chaux']) expect(MATERIALS.some((m) => m.id === id), id).toBe(true);
    expect(new Set(MATERIALS.map((m) => m.id)).size).toBe(MATERIALS.length);
  });
  it('filtres : par pièce, cotes min / max, diamètre, récents ; recherche dans la fiche technique', () => {
    const m = emptyMeta();
    const a = newObject(m, 'baignoires', { name: 'Baignoire îlot', w: 170, d: 80, h: 60 });
    const b = newObject(m, 'suspensions', { name: 'Suspension laiton', diameter: 45, h: 30, specs: { kelvin: '2700', source: 'Ampoule E27' }, lastUsedAt: 5 });
    const c = newObject(m, 'lits', { name: 'Lit', w: 160, d: 200, h: 95, rooms: ['chambre', 'bureau'] });
    const F = (p: object) => filterObjects([a, b, c], { ...emptyFilter(), ...p }, m).map((o) => o.name);
    expect(F({ room: 'sdb' })).toEqual(['Baignoire îlot']);
    expect(F({ room: 'bureau' })).toEqual(['Lit']);
    expect(F({ minW: 165 })).toEqual(['Baignoire îlot']);
    expect(F({ maxDiam: 50 })).toEqual(['Suspension laiton']);
    expect(F({ recent: true })).toEqual(['Suspension laiton']);
    expect(F({ q: 'e27' })).toEqual(['Suspension laiton']);
    expect(F({ q: 'salle de bain' })).toEqual(['Baignoire îlot']);
  });
  it('niveau de représentation', () => {
    expect(reprOf({})).toBe('detaille'); expect(reprOf({ model3d: { blobId: 'x', name: 'a.glb', format: 'glb' } })).toBe('fidele');
    expect(reprOf({ repr: 'simple', model3d: { blobId: 'x', name: 'a.glb', format: 'glb' } })).toBe('simple');
  });
  it('température de couleur → teinte', () => { expect(kelvinToHex(2700)).toMatch(/^#ff[a-f0-9]{4}$/); expect(kelvinToHex(6500)).toMatch(/^#ff?f/); });
});
