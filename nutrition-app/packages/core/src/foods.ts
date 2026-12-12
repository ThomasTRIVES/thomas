/**
 * Catalogue d'aliments (Ciqual, ANSES, CC BY 4.0) et calcul nutritionnel des recettes.
 * Les valeurs sont pour 100 g de partie comestible. Une valeur inconnue reste null :
 * elle n'est jamais remplacée par 0 ni estimée.
 */

export interface Food {
  code: number;
  fr: string;
  en: string;
  group: string;
  /** vrai si une valeur du fichier source est du type « < x » (convertie en 0) */
  censored: boolean;
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
  sugars: number | null;
  satFat: number | null;
  salt: number | null;
  /** index de recherche normalisé (rempli par loadCiqual) */
  _n?: string;
}

export interface CiqualFile {
  source: string; url: string; licence: string; version: string;
  groups: Record<string, string>;
  fields: string[];
  foods: Array<Array<string | number | null>>;
}

export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function loadCiqual(file: CiqualFile): Food[] {
  const idx = Object.fromEntries(file.fields.map((f, i) => [f, i]));
  return file.foods.map(r => {
    const num = (k: string) => (r[idx[k]] as number | null);
    const f: Food = {
      code: r[idx.code] as number, fr: r[idx.fr] as string, en: r[idx.en] as string,
      group: file.groups[r[idx.grp] as string] ?? '', censored: r[idx.censored] === 1,
      kcal: num('kcal'), protein: num('protein'), carbs: num('carbs'), fat: num('fat'),
      fiber: num('fiber'), sugars: num('sugars'), satFat: num('sat_fat'), salt: num('salt'),
    };
    f._n = normalizeText(f.fr + ' ' + f.en);
    return f;
  });
}

/** Recherche tolérante : accents/ligatures ignorés, chaque mot doit débuter un mot du nom. */
export function searchFoods(foods: Food[], query: string, limit = 30): Food[] {
  const tokens = normalizeText(query).split(' ').filter(Boolean);
  if (!tokens.length) return [];
  const scored: Array<[number, Food]> = [];
  for (const f of foods) {
    const name = normalizeText(f.fr);
    const words = name.split(' ');
    const all = f._n ?? name;
    let score = 0;
    let ok = true;
    for (const t of tokens) {
      if (words.includes(t)) score += 3;
      else if (words.some(w => w.startsWith(t))) score += 2;
      else if (all.includes(t)) score += 0.5;       // trouvé seulement dans le nom anglais / en milieu de mot
      else { ok = false; break; }
    }
    if (!ok) continue;
    if (words[0] === tokens[0]) score += 2;           // le nom commence par le premier mot demandé
    if (hasCompleteMacros(f)) score += 1;
    score -= name.length / 200;                        // à égalité : noms courts d'abord
    scored.push([score, f]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  return scored.slice(0, limit).map(x => x[1]);
}

export function hasCompleteMacros(f: Food): boolean {
  return f.kcal != null && f.protein != null && f.carbs != null && f.fat != null;
}

export interface Macros {
  kcal: number; proteinG: number; carbsG: number; fatG: number;
  fiberG: number; sugarsG: number; satFatG: number; saltG: number;
}
const ZERO: Macros = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, sugarsG: 0, satFatG: 0, saltG: 0 };

export interface IngredientLine { food: Food; grams: number }

export type Provenance = 'calculated_ciqual';

export interface NutritionResult {
  /** total pour la recette entière */
  total: Macros;
  /** total ÷ portions */
  perServing: Macros;
  servings: number;
  provenance: Provenance;
  /** vrai si TOUS les ingrédients ont kcal + protéines + glucides + lipides connus */
  complete: boolean;
  /** ingrédients dont les macros principales sont inconnues : exclus du total, signalés à l'utilisateur */
  incomplete: string[];
  /** ingrédients dont une valeur source est « < x » (convertie en 0) */
  censored: string[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function computeNutrition(lines: IngredientLine[], servings: number): NutritionResult {
  if (!(servings > 0)) throw new Error('Le nombre de portions doit être supérieur à 0.');
  const total = { ...ZERO };
  const incomplete: string[] = [];
  const censored: string[] = [];
  for (const { food, grams } of lines) {
    if (!(grams >= 0)) throw new Error(`Quantité invalide pour « ${food.fr} ».`);
    if (!hasCompleteMacros(food)) { incomplete.push(food.fr); continue; }
    if (food.censored) censored.push(food.fr);
    const k = grams / 100;
    total.kcal += (food.kcal as number) * k;
    total.proteinG += (food.protein as number) * k;
    total.carbsG += (food.carbs as number) * k;
    total.fatG += (food.fat as number) * k;
    total.fiberG += (food.fiber ?? 0) * k;
    total.sugarsG += (food.sugars ?? 0) * k;
    total.satFatG += (food.satFat ?? 0) * k;
    total.saltG += (food.salt ?? 0) * k;
  }
  const round = (m: Macros): Macros => ({
    kcal: Math.round(m.kcal), proteinG: r1(m.proteinG), carbsG: r1(m.carbsG), fatG: r1(m.fatG),
    fiberG: r1(m.fiberG), sugarsG: r1(m.sugarsG), satFatG: r1(m.satFatG), saltG: r1(m.saltG),
  });
  const per: Macros = {
    kcal: total.kcal / servings, proteinG: total.proteinG / servings, carbsG: total.carbsG / servings,
    fatG: total.fatG / servings, fiberG: total.fiberG / servings, sugarsG: total.sugarsG / servings,
    satFatG: total.satFatG / servings, saltG: total.saltG / servings,
  };
  return {
    total: round(total), perServing: round(per), servings, provenance: 'calculated_ciqual',
    complete: incomplete.length === 0, incomplete, censored,
  };
}
