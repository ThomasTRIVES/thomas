import { describe, it, expect } from 'vitest';
import { generatePlan, excludedTerm, type PlanRecipe } from '../src/planner';
import { planStores, basketsByStore, weeklyToMonthly } from '../src/stores';
import type { PriceObs } from '../src/prices';

const M = (kcal: number, p: number) => ({ kcal, proteinG: p, carbsG: 0, fatG: 0, fiberG: 0, sugarsG: 0, satFatG: 0, saltG: 0 });
const rec = (id: string, title: string, kcal: number, p: number, labels: string[], complete = true): PlanRecipe => ({
  id, title, servings: 1, perServing: M(kcal, p), complete,
  ings: labels.map((l, i) => ({ id: id + i, label: l, food_code: null, quantity: 100, unit: 'g' as const })),
});
const base = { stock: [], dates: ['2030-01-01', '2030-01-02'], slots: ['lunch', 'dinner'] as const, persons: 1, target: { kcal: 2000, proteinG: 150 }, exclude: [] as string[] };

describe('generatePlan', () => {
  it('exclut les recettes contenant un aliment interdit (allergie) et le dit', () => {
    const r = generatePlan({ ...base, slots: ['lunch'], recipes: [rec('a', 'Pad thaï', 700, 40, ['Nouilles', 'Cacahuètes']), rec('b', 'Riz poulet', 700, 50, ['Riz', 'Poulet'])], exclude: ['cacahuète'] });
    expect(r.proposals.every(p => p.recipeId === 'b')).toBe(true);
    expect(r.skipped[0].title).toBe('Pad thaï');
  });
  it('n\'utilise pas une recette aux macros incomplètes', () => {
    const r = generatePlan({ ...base, recipes: [rec('a', 'X', 700, 40, ['Riz'], false)] });
    expect(r.proposals).toHaveLength(0); expect(r.warnings.length).toBeGreaterThan(0);
  });
  it('adapte les portions à la cible (2 personnes, déjeuner ≈ 750 kcal chacun → 2 portions de 700)', () => {
    const r = generatePlan({ ...base, dates: ['2030-01-01'], target: { kcal: 1400, proteinG: 100 }, persons: 2, recipes: [rec('a', 'Riz poulet', 700, 50, ['Riz'])] });
    expect(r.proposals[0].servings).toBe(2); expect(r.proposals[0].kcalPerPerson).toBe(700);
  });
  it('préfère la recette dont les ingrédients sont déjà au frigo et ne remplit pas les créneaux occupés', () => {
    const stock = [{ id: 's', label: 'Riz', food_code: null, quantity: 5000, unit: 'g' as const }];
    const r = generatePlan({ ...base, slots: ['lunch'], dates: ['2030-01-01'], stock, recipes: [rec('a', 'Pâtes', 700, 50, ['Pâtes']), rec('b', 'Riz', 700, 50, ['Riz'])] });
    expect(r.proposals[0].recipeId).toBe('b');
    const r2 = generatePlan({ ...base, slots: ['lunch'], dates: ['2030-01-01'], occupied: new Set(['2030-01-01|lunch']), recipes: [rec('a', 'Pâtes', 700, 50, ['Pâtes'])] });
    expect(r2.proposals).toHaveLength(0);
  });
  it('varie les repas quand c\'est possible', () => {
    const r = generatePlan({ ...base, slots: ['lunch'], dates: ['2030-01-01', '2030-01-02'], recipes: [rec('a', 'A', 700, 50, ['x']), rec('b', 'B', 700, 50, ['y'])] });
    expect(new Set(r.proposals.map(p => p.recipeId)).size).toBe(2);
  });
  it('refuse une cible absente', () => { expect(() => generatePlan({ ...base, target: { kcal: 0, proteinG: 0 }, recipes: [] })).toThrow(); });
  it('excludedTerm ne confond pas des mots proches', () => {
    expect(excludedTerm([{ id: '1', label: 'Lait de coco', food_code: null, quantity: 1, unit: 'g' }], ['noix'])).toBeNull();
  });
});

const obs = (id: string, store: string, label: string, unit_price: number, unit: 'g' | 'piece' = 'g', source: PriceObs['source'] = 'manual'): PriceObs =>
  ({ id, store_id: store, label, pack_qty: 1000, unit, price_eur: unit_price, unit_price, promo: false, source, observed_on: new Date().toISOString().slice(0, 10) });

describe('planStores', () => {
  const prices = [obs('1', 'lidl', 'riz', 2), obs('2', 'carre', 'riz', 3), obs('3', 'lidl', 'poulet', 10), obs('4', 'gf', 'poulet', 8), obs('5', 'gf', 'courgette', 2)];
  const lines = [
    { id: 'L1', label: 'Riz', unit: 'g' as const, quantity: 1000 }, { id: 'L2', label: 'Poulet', unit: 'g' as const, quantity: 1000 },
    { id: 'L3', label: 'Courgette', unit: 'g' as const, quantity: 1000 }, { id: 'L4', label: 'Safran', unit: 'g' as const, quantity: 10 },
  ];
  it('prend le moins cher par article et ne devine pas les prix inconnus', () => {
    const p = planStores(lines, prices);
    expect(p.assignments.find(a => a.lineId === 'L1')?.storeId).toBe('lidl');
    expect(p.assignments.find(a => a.lineId === 'L2')?.storeId).toBe('gf');
    expect(p.unpriced).toEqual(['L4']); expect(p.total).toBe(12); expect(p.extraVsCheapest).toBe(0);
  });
  it('respecte « 2 magasins max » et chiffre le surcoût', () => {
    const p = planStores(lines, prices, { maxStores: 1 });
    expect(p.storeIds).toHaveLength(1);
    expect(p.storeIds[0]).toBe('gf');     // couvre poulet + courgette ; riz non vendu là -> non couvert
    expect(p.uncovered).toEqual(['L1']);
  });
  it('2 magasins : couvre tout, surcoût calculé', () => {
    const p = planStores(lines, prices, { maxStores: 2 });
    expect(p.uncovered).toEqual([]); expect(p.storeIds.length).toBeLessThanOrEqual(2); expect(p.total).toBe(12);
  });
});

describe('basketsByStore', () => {
  const prices = [obs('1', 'lidl', 'riz', 2), obs('2', 'carre', 'riz', 3), obs('3', 'lidl', 'poulet', 10)];
  const lines = [{ id: 'A', label: 'Riz', unit: 'g' as const, quantity: 1000 }, { id: 'B', label: 'Poulet', unit: 'g' as const, quantity: 500 }];
  it('totalise par magasin sans compléter les prix manquants', () => {
    const b = basketsByStore(lines, prices);
    const lidl = b.find(x => x.storeId === 'lidl')!, carre = b.find(x => x.storeId === 'carre')!;
    expect(lidl.covered).toBe(2); expect(lidl.coveredTotal).toBe(7);
    expect(carre.covered).toBe(1); expect(carre.coveredTotal).toBe(3); expect(carre.missing).toEqual(['B']);
    expect(b[0].storeId).toBe('lidl');
  });
  it('mensualise un budget hebdomadaire', () => { expect(weeklyToMonthly(40)).toBe(173.33); });
});
