// Module Inspirations : palette mesurée, liens Pinterest, recherche / filtres, tableaux, correspondances
// bibliothèque, plan « Reproduire cette ambiance » (cotes réelles, rien de forcé), PDF des moodboards.
import { describe, expect, it } from 'vitest';
import { ambiancePlan, emptyInspoFilter, filterInspos, firstUrl, fitFreeSpot, floorMaterialFor, guessSub, isPinterestUrl, libraryMatches, moveToBoard, normalizePin, orderInBoard, paletteFromPixels, pinIdOf, pinterestSearchUrl, reorder, seenOf, type Board, type Inspo } from '../src/model/inspiration';
import { demoObjects, emptyMeta, nearestColorName } from '../src/model/library';
import { newRoom } from '../src/model/defaults';
import { itemFromLibrary } from '../src/store/actions';
import { jpegSize, pdfFromJpeg } from '../src/model/pdf';
import { itemRect, rectInsideRoom, rectsOverlap } from '../src/model/geometry';

const meta = emptyMeta(); const objects = demoObjects(meta);
const px = (cols: [number, number, number, number][]) => { const a: number[] = []; for (const [r, g, b, n] of cols) for (let i = 0; i < n; i++) a.push(r, g, b, 255); return new Uint8ClampedArray(a); };
const I = (p: Partial<Inspo>): Inspo => ({ id: 'i' + Math.random(), name: 'x', note: '', addedAt: 1, boards: [], tags: [], ...p });

describe('palette mesurée', () => {
  it('retrouve les couleurs et leurs proportions', () => {
    const p = paletteFromPixels(px([[232, 220, 198, 700], [111, 143, 95, 200], [30, 30, 30, 100]]), 5);
    expect(p[0].hex).toBe('#e8dcc6'); expect(p[0].share).toBeCloseTo(0.7, 2);
    expect(p.map((c) => nearestColorName(c.hex))).toEqual(['Crème', 'Vert olive', 'Noir']);
  });
  it('ignore les pixels transparents et les couleurs anecdotiques (< 3 %)', () => {
    const a = px([[200, 0, 0, 98], [0, 0, 200, 2]]); for (let i = 0; i < 8; i += 4) a[a.length - 1 - i] = 0;
    expect(paletteFromPixels(a)).toHaveLength(1);
    expect(paletteFromPixels(new Uint8ClampedArray(0))).toEqual([]);
  });
});

describe('Pinterest : liens officiels, rien de simulé', () => {
  it('reconnaît les liens Pinterest et extrait l’épingle', () => {
    expect(isPinterestUrl('https://www.pinterest.fr/pin/99360735500167749/')).toBe(true);
    expect(isPinterestUrl('https://pin.it/abc123')).toBe(true);
    expect(isPinterestUrl('https://fr.pinterest.com/pin/1234567/')).toBe(true);
    expect(isPinterestUrl('https://pinterest.evil.com.example.org/')).toBe(false);
    expect(isPinterestUrl('pas une url')).toBe(false);
    expect(pinIdOf('https://www.pinterest.fr/pin/chambre-cosy--99360735500167749/')).toBe('99360735500167749');
    expect(firstUrl('Regarde https://pin.it/3xYz. Top !')).toBe('https://pin.it/3xYz');
    expect(pinterestSearchUrl('cuisine avec îlot')).toBe('https://www.pinterest.fr/search/pins/?q=cuisine%20avec%20%C3%AElot');
  });
  it('normalise une épingle de l’API v5 (champs réellement fournis)', () => {
    const p = normalizePin({ id: '42', title: 'Salon', media: { images: { '600x': { url: 'https://i.pinimg.com/600x/a.jpg', width: 600, height: 900 } } }, board_id: 'b1' });
    expect(p).toMatchObject({ id: '42', image: 'https://i.pinimg.com/600x/a.jpg', w: 600, h: 900, url: 'https://www.pinterest.com/pin/42/' });
    expect(normalizePin({ id: '1', media: {} })).toBeNull();
  });
});

describe('recherche, filtres et tableaux', () => {
  const b: Board[] = [{ id: 'b1', name: 'Ma future chambre', order: [], createdAt: 1 }, { id: 'b2', name: 'Bureau', order: [], createdAt: 2 }];
  const list = [
    I({ id: 'a', name: 'Chambre lin', note: 'tête de lit en rotin', tags: ['cosy'], boards: ['b1'], room: 'chambre', style: 'Scandinave', budget: 'moyen', surface: 12, palette: [{ hex: '#e8dcc6', share: 0.8 }], manual: [{ label: 'Lits doubles', kind: 'meuble', sub: 'lits', sure: 'toi' }] }),
    I({ id: 'c', name: 'Bureau noyer', boards: ['b2'], room: 'bureau', style: 'Minimaliste', budget: 'premium', surface: 9, palette: [{ hex: '#2f5fa3', share: 0.6 }], favorite: true, analysis: { at: 1, by: 'ia', materials: [{ label: 'Noyer', sure: 'reconnu' }], items: [] } }),
  ];
  const F = (p: object) => filterInspos(list, { ...emptyInspoFilter(), ...p }, b, meta).map((i) => i.id);
  it('cherche dans mes inspirations (sans accents, plusieurs mots, tableaux, éléments)', () => {
    expect(F({ q: 'tete de lit' })).toEqual(['a']);
    expect(F({ q: 'chambre cosy' })).toEqual(['a']);
    expect(F({ q: 'future chambre' })).toEqual(['a']);
    expect(F({ q: 'lits doubles' })).toEqual(['a']);
    expect(F({ q: 'noyer' })).toEqual(['c']);
    expect(F({ q: 'piscine' })).toEqual([]); // jamais de faux résultat
  });
  it('filtre par pièce, style, couleur mesurée, matériau, mobilier, budget, surface, favoris, tableau', () => {
    expect(F({ room: 'bureau' })).toEqual(['c']); expect(F({ style: 'scandinave' })).toEqual(['a']);
    expect(F({ color: 'Bleu' })).toEqual(['c']); expect(F({ material: 'noyer' })).toEqual(['c']);
    expect(F({ furniture: 'lits' })).toEqual(['a']); expect(F({ budget: 'premium' })).toEqual(['c']);
    expect(F({ minSurface: 10 })).toEqual(['a']); expect(F({ maxSurface: 10 })).toEqual(['c']);
    expect(F({ favorites: true })).toEqual(['c']); expect(F({ board: 'b1' })).toEqual(['a']);
  });
  it('réorganise librement et déplace d’un tableau à l’autre', () => {
    const bd: Board = { id: 'x', name: 'x', order: [], createdAt: 0 };
    const items = [I({ id: '1', addedAt: 3 }), I({ id: '2', addedAt: 2 }), I({ id: '3', addedAt: 1 })];
    expect(orderInBoard(items, bd).map((i) => i.id)).toEqual(['1', '2', '3']);
    const nb = reorder(bd, ['1', '2', '3'], '3', 0); expect(orderInBoard(items, nb).map((i) => i.id)).toEqual(['3', '1', '2']);
    expect(moveToBoard(I({ boards: ['b1', 'b3'] }), 'b1', 'b2').boards).toEqual(['b3', 'b2']);
  });
});

describe('correspondances avec la bibliothèque', () => {
  it('devine la sous-catégorie d’un libellé libre', () => {
    expect(guessSub('canapé 3 places en lin', meta)?.id).toBe('canapes');
    expect(guessSub('suspension en rotin', meta)?.id).toBe('suspensions');
    expect(guessSub('parquet chêne clair', meta, 'revetement')?.id).toBe('parquets');
    expect(guessSub('zzz', meta)).toBeUndefined();
  });
  it('propose mes objets d’abord, sinon le modèle générique', () => {
    const m = libraryMatches(I({ manual: [{ label: 'Canapé', kind: 'meuble', sub: 'canapes', sure: 'toi' }, { label: 'Lampe', kind: 'luminaire', sub: 'lampes', sure: 'toi' }] }), objects, meta);
    expect(m[0].own[0].name).toBe('Canapé 3 places (démo)');
    expect(m[1].own).toHaveLength(0); expect(m[1].generic?.dimSource).toBe('estime');
  });
  it('fusionne IA et saisie sans doublon', () => {
    expect(seenOf(I({ manual: [{ label: 'Canapés droits', kind: 'meuble', sub: 'canapes', sure: 'toi' }], analysis: { at: 1, by: 'ia', materials: [], items: [{ label: 'canapé lin', kind: 'meuble', sub: 'canapes', sure: 'reconnu' }, { label: 'plante', kind: 'plante', sure: 'suppose' }] } }))).toHaveLength(2);
  });
});

describe('Reproduire cette ambiance : vraie pièce, vraies cotes, rien de forcé', () => {
  const toItem = (o: Parameters<typeof itemFromLibrary>[0], r: Parameters<typeof itemFromLibrary>[2]) => itemFromLibrary(o, meta, r);
  const inspo = I({ palette: [{ hex: '#e8dcc6', share: 0.7 }, { hex: '#c4572b', share: 0.2 }], analysis: { at: 1, by: 'ia', materials: [], floor: { label: 'parquet chêne clair', sure: 'reconnu' }, items: [] },
    manual: [{ label: 'Canapé', kind: 'meuble', sub: 'canapes', sure: 'toi' }, { label: 'Tapis', kind: 'textile', sub: 'tapis', sure: 'toi' }, { label: 'Tableau', kind: 'deco', sub: 'tableaux', sure: 'toi' }] });
  it('applique palette mesurée, sol identifié et objets qui tiennent', () => {
    const room = newRoom('Salon', 400, 350, 250); const p = ambiancePlan(inspo, room, objects, meta, toItem);
    expect(p.wall?.hex).toBe('#e8dcc6'); expect(p.room.wallColors['*']).toBe('#e8dcc6');
    expect(p.accent?.name).toBe('Terracotta');
    expect(p.floor?.mat.id).toBe('chene-clair'); expect(p.room.floor.material).toBe('parquet');
    expect(p.lines.every((l) => l.ok)).toBe(true);
    const sofa = p.room.items.find((i) => i.name === 'Canapé 3 places (démo)')!; expect([sofa.w, sofa.d, sofa.h]).toEqual([220, 95, 80]);
    for (const it of p.room.items.filter((i) => !i.mount)) expect(rectInsideRoom(p.room, itemRect(p.room, it))).toBe(true);
    const frame = p.room.items.find((i) => i.mount); expect(frame?.mount?.wall).toBeTruthy();
    expect(room.items).toHaveLength(0); // la pièce d'origine n'est pas modifiée
  });
  it('refuse ce qui ne tient pas, avec la raison (jamais forcé au centre)', () => {
    const tiny = newRoom('Placard', 150, 120, 250); const p = ambiancePlan(inspo, tiny, objects, meta, toItem);
    const sofa = p.lines.find((l) => l.match.seen.sub === 'canapes')!; expect(sofa.ok).toBe(false); expect(sofa.why).toMatch(/ne tient pas/);
    const solids = p.room.items.filter((i) => !i.mount && i.type !== 'rug');
    for (let a = 0; a < solids.length; a++) for (let b = a + 1; b < solids.length; b++) expect(rectsOverlap(itemRect(p.room, solids[a]), itemRect(p.room, solids[b]))).toBe(false);
    const low = newRoom('Combles', 400, 400, 70); expect(ambiancePlan(inspo, low, objects, meta, toItem).lines.find((l) => l.match.seen.sub === 'canapes')!.why).toMatch(/Trop haut/);
  });
  it('sans analyse : sol conservé, options respectées', () => {
    const room = newRoom('Salon', 400, 350, 250); const p = ambiancePlan(I({ palette: inspo.palette, manual: inspo.manual }), room, objects, meta, toItem, { colors: false, skip: ['tapis'] });
    expect(p.floor).toBeUndefined(); expect(p.wall).toBeUndefined(); expect(p.lines.map((l) => l.match.seen.sub)).not.toContain('tapis');
    expect(floorMaterialFor('sol en béton ciré')?.id).toBe('beton-cire'); expect(floorMaterialFor('nuage')).toBeUndefined();
  });
  it('emplacement libre : null quand la pièce est pleine', () => {
    const r = newRoom('R', 100, 100, 250); const it = toItem(objects.find((o) => o.sub === 'canapes')!, r); expect(fitFreeSpot(r, it)).toBeNull();
  });
});

describe('PDF des moodboards', () => {
  // JPEG 2×1 minimal (en-tête SOF0 suffisant pour le PDF)
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xc0, 0, 17, 8, 0, 1, 0, 2, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);
  it('lit la taille du JPEG et produit un PDF valide', () => {
    expect(jpegSize(jpg)).toEqual({ w: 2, h: 1 });
    const pdf = new TextDecoder('latin1').decode(pdfFromJpeg(jpg, 'Mon moodboard'));
    expect(pdf.startsWith('%PDF-1.4')).toBe(true); expect(pdf).toContain('/MediaBox [0 0 842 595]'); expect(pdf).toContain('/Filter /DCTDecode');
    expect(pdf).toContain('/Title (Mon moodboard)'); expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
    const xref = Number(/startxref\n(\d+)/.exec(pdf)![1]); expect(pdf.slice(xref, xref + 4)).toBe('xref');
    expect(() => pdfFromJpeg(new Uint8Array([1, 2, 3]))).toThrow();
  });
});
