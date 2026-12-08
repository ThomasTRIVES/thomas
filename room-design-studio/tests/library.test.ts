import { describe, expect, it } from 'vitest';
import fs from 'fs';
import { extractProduct, dimsFromText, toCm } from '../src/model/productExtract';
import { emptyMeta, filterObjects, emptyFilter, newObject, sceneDims, hasDims, dimsLabel, nearestColorName, demoObjects } from '../src/model/library';

describe('extraction page produit', () => {
  it('IKEA : JSON-LD (nom, prix, cotes produit, photos, modèle 3D) sans prendre les cotes du colis', () => {
    const html = fs.readFileSync('tests/fixtures/ikea-micke.html', 'utf8');
    const p = extractProduct(html, 'https://www.ikea.com/fr/fr/p/micke-bureau-blanc-80213074/');
    expect(p.name).toContain('MICKE');
    expect(p.brand).toBe('IKEA');
    expect(p.price).toBe(89.99); expect(p.currency).toBe('EUR');
    expect([p.w, p.d, p.h]).toEqual([105, 50, 75]);
    expect(p.sources.dims).toBe('jsonld');
    expect(p.weight).toBeUndefined(); // 28 kg = poids du colis, ignoré
    expect(p.images.length).toBeGreaterThan(3);
    expect(p.models3d[0]).toMatch(/\.glb/);
    expect(p.model).toBe('802.130.74');
  });
  it('Open Graph seul', () => {
    const p = extractProduct('<meta property="og:title" content="Fauteuil &amp; repose-pieds"><meta property="og:image" content="/img/a.jpg"><meta property="product:price:amount" content="249,00"><meta property="product:price:currency" content="EUR">', 'https://exemple.fr/p/1');
    expect(p.name).toBe('Fauteuil & repose-pieds'); expect(p.images[0]).toBe('https://exemple.fr/img/a.jpg'); expect(p.price).toBe(249); expect(p.w).toBeUndefined();
  });
  it('cotes dans le texte, colis ignoré, unités', () => {
    expect(dimsFromText('Largeur : 140 cm Profondeur: 60cm Hauteur 74 cm')).toMatchObject({ w: 140, d: 60, h: 74 });
    expect(dimsFromText('Dimensions du colis : Largeur 80 cm. Largeur: 1200 mm')).toMatchObject({ w: 120 });
    expect(dimsFromText('Table 180 x 90 x 75 cm').note).toBeTruthy();
    expect(toCm('1,5 m')).toBe(150); expect(toCm({ value: 500, unitCode: 'MMT' })).toBe(50); expect(toCm('42')).toBeUndefined();
  });
});

describe('bibliothèque', () => {
  const meta = emptyMeta();
  it('cotes : jamais inventées, volume indicatif signalé', () => {
    const o = newObject(meta, 'bureaux');
    expect(hasDims(o)).toBe(false); expect(dimsLabel(o)).toBe('Dimensions à renseigner'); expect(o.dimSource).toBe('inconnu');
    expect(sceneDims(o, meta).indicative).toBe(true);
    const p = newObject(meta, 'grandes', { diameter: 50, h: 150 });
    expect(sceneDims(p, meta)).toEqual({ w: 50, d: 50, h: 150, indicative: false });
  });
  it('recherche et filtres', () => {
    const list = demoObjects(meta);
    expect(list.every((o) => o.demo && o.name.includes('démo'))).toBe(true);
    expect(filterObjects(list, { ...emptyFilter(), q: 'bureau' }, meta).map((o) => o.sub)).toEqual(['bureaux']);
    expect(filterObjects(list, { ...emptyFilter(), cat: 'plantes' }, meta)).toHaveLength(1);
    expect(filterObjects(list, { ...emptyFilter(), maxW: 130 }, meta).every((o) => (o.w ?? o.diameter)! <= 130)).toBe(true);
    expect(filterObjects(list, { ...emptyFilter(), color: 'Noir' }, meta).length).toBeGreaterThan(0);
    expect(filterObjects(list, { ...emptyFilter(), used: true }, meta, new Set([list[0].id]))).toHaveLength(1);
  });
  it('couleur nommée', () => { expect(nearestColorName('#fdfdfc')).toBe('Blanc'); expect(nearestColorName('#2a5d9f')).toBe('Bleu'); });
});
