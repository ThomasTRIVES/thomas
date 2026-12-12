/**
 * Recettes : macros par portion (Ciqual), besoins en stock, suggestion de déduction du frigo.
 * Rien n'est jamais déduit automatiquement : ces fonctions ne font que PROPOSER, l'utilisateur valide.
 */
import { computeNutrition, normalizeText, type Food, type NutritionResult } from './foods';
import type { Unit } from './prices';

export interface RecipeIngredient { id: string; label: string; food_code: number | null; quantity: number; unit: Unit }
export interface StockItem { id: string; label: string; food_code: number | null; quantity: number; unit: Unit; expires_on?: string | null }

export interface RecipeNutrition extends NutritionResult {
  /** ingrédients non calculables (unité ≠ g, ou aliment non lié au catalogue) : exclus des macros */
  notComputed: string[];
}

/** Macros d'une recette entière. Seuls les ingrédients en grammes liés à un aliment Ciqual sont comptés. */
export function recipeNutrition(ings: RecipeIngredient[], foods: Map<number, Food>, servings: number): RecipeNutrition {
  const lines: { food: Food; grams: number }[] = [];
  const notComputed: string[] = [];
  for (const i of ings) {
    const f = i.food_code != null ? foods.get(i.food_code) : undefined;
    if (!f || i.unit !== 'g') { notComputed.push(i.label); continue; }
    lines.push({ food: f, grams: i.quantity });
  }
  const r = computeNutrition(lines, servings);
  return { ...r, complete: r.complete && notComputed.length === 0, notComputed };
}

export interface Need { ingredient: RecipeIngredient; needed: number }

/** Quantités nécessaires pour `plannedServings` portions d'une recette prévue pour `recipeServings`. */
export function needsFor(ings: RecipeIngredient[], recipeServings: number, plannedServings: number): Need[] {
  if (!(recipeServings > 0) || !(plannedServings > 0)) throw new Error('Portions invalides.');
  const k = plannedServings / recipeServings;
  return ings.map(i => ({ ingredient: i, needed: Math.round(i.quantity * k * 1000) / 1000 }));
}

export interface Suggestion {
  ingredient: RecipeIngredient;
  needed: number;
  /** produit du frigo proposé (même unité, même aliment ou même nom), sinon null */
  item: StockItem | null;
  /** quantité proposée à déduire (≤ stock) */
  deduct: number;
  /** quantité manquante à acheter */
  missing: number;
}

function sameFood(i: RecipeIngredient, s: StockItem): boolean {
  if (i.food_code != null && s.food_code != null) return i.food_code === s.food_code;
  const a = normalizeText(i.label), b = normalizeText(s.label);
  return a === b || a.includes(b) || b.includes(a);
}

/** Propose, ingrédient par ingrédient, quoi déduire du frigo (périssable d'abord). Ne modifie rien. */
export function suggestDeductions(needs: Need[], stock: StockItem[]): Suggestion[] {
  const left = new Map(stock.map(s => [s.id, s.quantity]));
  return needs.map(({ ingredient, needed }) => {
    const cands = stock
      .filter(s => s.unit === ingredient.unit && (left.get(s.id) ?? 0) > 0 && sameFood(ingredient, s))
      .sort((a, b) => (a.expires_on ?? '9999').localeCompare(b.expires_on ?? '9999'));
    const item = cands[0] ?? null;
    if (!item) return { ingredient, needed, item: null, deduct: 0, missing: needed };
    const avail = left.get(item.id) ?? 0;
    const deduct = Math.min(needed, avail);
    left.set(item.id, avail - deduct);
    return { ingredient, needed, item, deduct, missing: Math.round((needed - deduct) * 1000) / 1000 };
  });
}

export interface GapLine { label: string; food_code: number | null; unit: Unit; missing: number }

/** Manquants cumulés sur plusieurs repas (même ingrédient + même unité regroupés), stock partagé entre les repas. */
export function shoppingGap(allNeeds: Need[], stock: StockItem[]): GapLine[] {
  const sugg = suggestDeductions(allNeeds, stock);
  const map = new Map<string, GapLine>();
  for (const s of sugg) {
    if (s.missing <= 0) continue;
    const key = `${s.ingredient.food_code ?? normalizeText(s.ingredient.label)}|${s.ingredient.unit}`;
    const g = map.get(key);
    if (g) g.missing = Math.round((g.missing + s.missing) * 1000) / 1000;
    else map.set(key, { label: s.ingredient.label, food_code: s.ingredient.food_code, unit: s.ingredient.unit, missing: s.missing });
  }
  return [...map.values()];
}
