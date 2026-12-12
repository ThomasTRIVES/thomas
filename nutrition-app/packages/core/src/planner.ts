/**
 * Génération d'un planning de repas à partir des recettes existantes.
 * Déterministe (pas d'aléatoire), explicable (chaque proposition a ses raisons), et jamais appliquée sans validation.
 * Garde-fous : recettes avec un ingrédient interdit/écarté exclues ; recettes aux macros incomplètes exclues ;
 * portions adaptées à la cible calorique ; priorité à ce qui est déjà dans le frigo (périssables d'abord).
 */
import { normalizeText, type Macros } from './foods';
import { needsFor, suggestDeductions, type RecipeIngredient, type StockItem } from './recipes';

export type Slot = 'breakfast' | 'lunch' | 'snack' | 'dinner';
export const SLOT_SHARE: Record<Slot, number> = { breakfast: 0.25, lunch: 0.35, snack: 0.1, dinner: 0.3 };

export interface PlanRecipe {
  id: string; title: string; servings: number; ings: RecipeIngredient[];
  perServing: Macros; complete: boolean;
}
export interface PlanInput {
  recipes: PlanRecipe[];
  stock: StockItem[];
  dates: string[];                      // YYYY-MM-DD
  slots: Slot[];
  persons: number;                      // nombre de personnes qui mangent
  target: { kcal: number; proteinG: number };   // cible quotidienne PAR PERSONNE
  /** termes écartés (allergies, interdits, aliments non aimés), comparés au nom des ingrédients */
  exclude: string[];
  /** créneaux déjà remplis : "YYYY-MM-DD|slot" */
  occupied?: Set<string>;
  today?: string;
}
export interface Proposal {
  date: string; slot: Slot; recipeId: string; title: string;
  servings: number; kcalPerPerson: number; proteinPerPerson: number; reasons: string[];
}
export interface PlanResult { proposals: Proposal[]; skipped: Array<{ title: string; reason: string }>; warnings: string[] }

const roundHalf = (n: number) => Math.round(n * 2) / 2;

export function excludedTerm(ings: RecipeIngredient[], exclude: string[]): string | null {
  const terms = exclude.map(normalizeText).filter(t => t.length >= 2);
  for (const i of ings) {
    const words = normalizeText(i.label).split(' ');
    const joined = ' ' + words.join(' ') + ' ';
    for (const t of terms) if (joined.includes(' ' + t) || joined.includes(t + ' ') || joined.includes(' ' + t + ' ')) return `${t} (dans « ${i.label} »)`;
  }
  return null;
}

export function generatePlan(inp: PlanInput): PlanResult {
  const warnings: string[] = [];
  const skipped: PlanResult['skipped'] = [];
  if (!(inp.persons > 0)) throw new Error('Nombre de personnes invalide.');
  if (!(inp.target.kcal > 0)) throw new Error('Cible calorique manquante : renseigne ton profil.');
  if (!inp.slots.length) throw new Error('Choisis au moins un moment de repas.');

  const eligible: PlanRecipe[] = [];
  for (const r of inp.recipes) {
    const ex = excludedTerm(r.ings, inp.exclude);
    if (ex) { skipped.push({ title: r.title, reason: `contient un aliment écarté : ${ex}` }); continue; }
    if (!r.complete || !(r.perServing.kcal > 0)) { skipped.push({ title: r.title, reason: 'macros incomplètes (ingrédient hors catalogue ou sans valeurs)' }); continue; }
    eligible.push(r);
  }
  eligible.sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  if (!eligible.length) warnings.push('Aucune recette utilisable : ajoute des recettes (avec ingrédients du catalogue) ou assouplis les exclusions.');

  const totalShare = inp.slots.reduce((s, k) => s + SLOT_SHARE[k], 0);
  const stock = inp.stock.map(s => ({ ...s }));
  const used = new Map<string, number>();
  const proposals: Proposal[] = [];
  const order: Slot[] = ['breakfast', 'lunch', 'snack', 'dinner'];

  for (const date of inp.dates) {
    for (const slot of order.filter(s => inp.slots.includes(s))) {
      if (inp.occupied?.has(`${date}|${slot}`) || !eligible.length) continue;
      const share = SLOT_SHARE[slot] / totalShare;
      const slotKcal = inp.target.kcal * share, slotProt = inp.target.proteinG * share;
      let best: { score: number; r: PlanRecipe; servings: number; kcal: number; prot: number; cov: number; soon: boolean } | null = null;
      for (const r of eligible) {
        const servings = Math.min(inp.persons * 2, Math.max(inp.persons * 0.5, roundHalf((inp.persons * slotKcal) / r.perServing.kcal)));
        const kcal = (servings / inp.persons) * r.perServing.kcal;
        const prot = (servings / inp.persons) * r.perServing.proteinG;
        const sugg = suggestDeductions(needsFor(r.ings, r.servings, servings), stock);
        const cov = sugg.length ? sugg.filter(x => x.item && x.missing <= 0).length / sugg.length : 0;
        const soon = sugg.some(x => x.item?.expires_on && inp.today && x.item.expires_on <= addDay(inp.today, 3));
        const score = Math.abs(kcal - slotKcal) / slotKcal
          + Math.max(0, slotProt - prot) / Math.max(slotProt, 1)
          + 0.8 * (1 - cov) - (soon ? 0.3 : 0) + 0.6 * (used.get(r.id) ?? 0);
        if (!best || score < best.score - 1e-9) best = { score, r, servings, kcal, prot, cov, soon };
      }
      if (!best) continue;
      const { r, servings, kcal, prot, cov, soon } = best;
      // consomme virtuellement le stock pour que les repas suivants en tiennent compte
      for (const s of suggestDeductions(needsFor(r.ings, r.servings, servings), stock)) {
        if (s.item && s.deduct > 0) { const it = stock.find(x => x.id === s.item!.id)!; it.quantity -= s.deduct; }
      }
      used.set(r.id, (used.get(r.id) ?? 0) + 1);
      const reasons = [`≈ ${Math.round(kcal)} kcal et ${Math.round(prot)} g de protéines par personne (cible du repas : ${Math.round(slotKcal)} kcal, ${Math.round(slotProt)} g)`];
      if (cov >= 1) reasons.push('tous les ingrédients sont déjà dans le frigo');
      else if (cov > 0) reasons.push(`${Math.round(cov * 100)} % des ingrédients déjà dans le frigo`);
      if (soon) reasons.push('utilise un produit qui périme bientôt');
      if ((used.get(r.id) ?? 0) > 1) reasons.push('déjà prévue ailleurs cette semaine (peu de recettes disponibles)');
      proposals.push({ date, slot, recipeId: r.id, title: r.title, servings, kcalPerPerson: Math.round(kcal), proteinPerPerson: Math.round(prot), reasons });
    }
  }
  if (eligible.length && eligible.length < 4) warnings.push('Peu de recettes : les repas se répéteront. Ajoute-en pour plus de variété.');
  return { proposals, skipped, warnings };
}

function addDay(ymd: string, n: number): string {
  const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
