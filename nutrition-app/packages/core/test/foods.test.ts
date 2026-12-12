import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadCiqual, searchFoods, computeNutrition, normalizeText, hasCompleteMacros, type CiqualFile, type Food } from '../src';

const file = JSON.parse(readFileSync(new URL('../../../web/public/data/ciqual.json', import.meta.url), 'utf8')) as CiqualFile;
const foods = loadCiqual(file);
const byCode = (c: number) => foods.find(f => f.code === c) as Food;

describe('catalogue Ciqual', () => {
  it('contient les 3484 aliments de la version 2025', () => {
    expect(foods.length).toBe(3484);
    expect(file.licence).toBe('CC BY 4.0');
  });
  it('la majorité des aliments ont des macros complètes', () => {
    expect(foods.filter(hasCompleteMacros).length).toBeGreaterThan(3200);
  });
  it('ne remplace jamais une valeur inconnue par 0', () => {
    const riz = byCode(9107); // riz précuit : kcal inconnues dans la source
    expect(riz.kcal).toBeNull();
    expect(hasCompleteMacros(riz)).toBe(false);
  });
});

describe('recherche', () => {
  it('ignore accents, majuscules et ligatures', () => {
    expect(normalizeText('Œuf À la Coque')).toBe('oeuf a la coque');
    expect(searchFoods(foods, 'oeuf dur').length).toBeGreaterThan(0);
    expect(searchFoods(foods, 'ŒUF dur')[0].fr.toLowerCase()).toContain('dur');
  });
  it('trouve riz cuit, courgette, fromage blanc, pâtes', () => {
    expect(searchFoods(foods, 'riz blanc cuit')[0].fr).toMatch(/riz/i);
    expect(searchFoods(foods, 'courgette')[0].fr).toMatch(/courgette/i);
    expect(searchFoods(foods, 'fromage blanc nature')[0].fr).toMatch(/fromage blanc/i);
    expect(searchFoods(foods, 'pates cuites')[0].fr).toMatch(/pâtes/i);
  });
  it('requête vide ou sans résultat', () => {
    expect(searchFoods(foods, '  ')).toEqual([]);
    expect(searchFoods(foods, 'zzzzqqq')).toEqual([]);
  });
});

describe('calcul nutritionnel (vérifié à la main)', () => {
  it('200 g de riz cuit (155/3,15/33,2/0,7 pour 100 g) = 310 kcal, 6,3 P, 66,4 G, 1,4 L', () => {
    const riz = byCode(9104);
    const r = computeNutrition([{ food: riz, grams: 200 }], 1);
    expect(r.total.kcal).toBe(310);
    expect(r.total.proteinG).toBe(6.3);
    expect(r.total.carbsG).toBe(66.4);
    expect(r.total.fatG).toBe(1.4);
    expect(r.provenance).toBe('calculated_ciqual');
    expect(r.complete).toBe(true);
  });
  it('divise par le nombre de portions', () => {
    const r = computeNutrition([{ food: byCode(9104), grams: 400 }], 2);
    expect(r.perServing.kcal).toBe(310);
    expect(r.total.kcal).toBe(620);
  });
  it('signale les ingrédients à macros inconnues sans les compter comme 0 en silence', () => {
    const r = computeNutrition([{ food: byCode(9104), grams: 100 }, { food: byCode(9107), grams: 100 }], 1);
    expect(r.complete).toBe(false);
    expect(r.incomplete).toEqual([byCode(9107).fr]);
    expect(r.total.kcal).toBe(155);
  });
  it('rejette portions nulles et quantités négatives', () => {
    expect(() => computeNutrition([], 0)).toThrow();
    expect(() => computeNutrition([{ food: byCode(9104), grams: -5 }], 1)).toThrow();
  });
});
