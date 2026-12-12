import { describe, it, expect } from 'vitest';
import { recipeNutrition, needsFor, suggestDeductions, shoppingGap, type RecipeIngredient, type StockItem } from '../src/recipes';
import type { Food } from '../src/foods';

const food = (code: number, fr: string, kcal: number | null): Food => ({
  code, fr, en: fr, group: '', censored: false, kcal, protein: kcal == null ? null : 10, carbs: kcal == null ? null : 20, fat: kcal == null ? null : 5,
  fiber: null, sugars: null, satFat: null, salt: null,
});
const foods = new Map([[1, food(1, 'Riz', 130)], [2, food(2, 'Inconnu', null)]]);
const ing = (id: string, label: string, q: number, unit: 'g' | 'ml' | 'piece' = 'g', code: number | null = null): RecipeIngredient =>
  ({ id, label, quantity: q, unit, food_code: code });
const st = (id: string, label: string, q: number, unit: 'g' | 'ml' | 'piece' = 'g', code: number | null = null, exp: string | null = null): StockItem =>
  ({ id, label, quantity: q, unit, food_code: code, expires_on: exp });

describe('recipeNutrition', () => {
  it('calcule par portion depuis Ciqual', () => {
    const r = recipeNutrition([ing('a', 'Riz', 400, 'g', 1)], foods, 2);
    expect(r.total.kcal).toBe(520); expect(r.perServing.kcal).toBe(260); expect(r.complete).toBe(true);
  });
  it('signale ce qui ne peut pas être calculé, sans inventer', () => {
    const r = recipeNutrition([ing('a', 'Riz', 100, 'g', 1), ing('b', 'Oeufs', 2, 'piece', 1), ing('c', 'Sel', 5, 'g', null), ing('d', 'X', 50, 'g', 2)], foods, 1);
    expect(r.complete).toBe(false);
    expect(r.notComputed).toEqual(['Oeufs', 'Sel']);
    expect(r.incomplete).toEqual(['Inconnu']);
    expect(r.total.kcal).toBe(130);
  });
});

describe('needsFor', () => {
  it('met les quantités à l\'échelle des portions', () => {
    const n = needsFor([ing('a', 'Riz', 400)], 4, 2);
    expect(n[0].needed).toBe(200);
  });
  it('refuse des portions invalides', () => { expect(() => needsFor([], 0, 1)).toThrow(); expect(() => needsFor([], 1, 0)).toThrow(); });
});

describe('suggestDeductions', () => {
  it('propose le produit correspondant, plafonné au stock, avec le manquant', () => {
    const [s] = suggestDeductions(needsFor([ing('a', 'Riz', 300, 'g', 1)], 1, 1), [st('s1', 'Riz basmati', 200, 'g', 1)]);
    expect(s.item?.id).toBe('s1'); expect(s.deduct).toBe(200); expect(s.missing).toBe(100);
  });
  it('ne mélange pas les unités et ne propose rien sans correspondance', () => {
    const [s] = suggestDeductions(needsFor([ing('a', 'Lait', 500, 'ml')], 1, 1), [st('s1', 'Lait', 2, 'piece')]);
    expect(s.item).toBeNull(); expect(s.deduct).toBe(0); expect(s.missing).toBe(500);
  });
  it('privilégie le produit qui périme en premier', () => {
    const [s] = suggestDeductions(needsFor([ing('a', 'Yaourt', 2, 'piece')], 1, 1), [
      st('late', 'Yaourt', 4, 'piece', null, '2030-01-10'), st('soon', 'Yaourt', 4, 'piece', null, '2030-01-02')]);
    expect(s.item?.id).toBe('soon');
  });
  it('ne déduit pas deux fois le même stock pour deux ingrédients', () => {
    const r = suggestDeductions(needsFor([ing('a', 'Riz', 150, 'g', 1), ing('b', 'Riz', 150, 'g', 1)], 1, 1), [st('s', 'Riz', 200, 'g', 1)]);
    expect(r[0].deduct + r[1].deduct).toBe(200);
  });
});

describe('shoppingGap', () => {
  it('cumule les manquants de plusieurs repas et partage le stock', () => {
    const needs = [...needsFor([ing('a', 'Riz', 200, 'g', 1)], 2, 2), ...needsFor([ing('b', 'Riz', 200, 'g', 1)], 2, 2)];
    const g = shoppingGap(needs, [st('s', 'Riz', 100, 'g', 1)]);
    expect(g).toEqual([{ label: 'Riz', food_code: 1, unit: 'g', missing: 300 }]);
  });
  it('rien à acheter si le stock suffit', () => {
    expect(shoppingGap(needsFor([ing('a', 'Riz', 100, 'g', 1)], 1, 1), [st('s', 'Riz', 500, 'g', 1)])).toEqual([]);
  });
});
