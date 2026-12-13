/**
 * Choix du magasin pour chaque article de la liste : le moins cher parmi les prix OBSERVÉS (saisis / tickets).
 * Option « pas plus de N magasins » : on choisit les N magasins qui couvrent le plus d'articles, puis le coût le plus bas.
 * Un article sans prix connu n'est jamais deviné : il reste sans magasin.
 */
import { estimateCost, isStale, latestPerStore, matches, unitFamily, type PriceObs, type Unit } from './prices';

export interface ShopLine { id: string; label: string; unit: Unit; quantity: number }
export interface Assignment { lineId: string; storeId: string; cost: number; unitPrice: number; stale: boolean; source: PriceObs['source'] }
export interface StorePlan {
  assignments: Assignment[];
  /** articles sans aucun prix connu */
  unpriced: string[];
  /** articles avec un prix ailleurs mais pas dans les magasins retenus (contrainte du nombre de magasins) */
  uncovered: string[];
  storeIds: string[];
  total: number;
  /** surcoût dû à la limite de magasins, par rapport au « moins cher partout » */
  extraVsCheapest: number;
}

export function priceCandidates(line: ShopLine, prices: PriceObs[], today: Date) {
  const all = latestPerStore(prices.filter(o => o.store_id && o.unit === line.unit && unitFamily(o.unit) === unitFamily(line.unit) && matches(o, line.label)));
  const out: Array<Assignment> = [];
  for (const o of all) {
    const cost = estimateCost(o, line.quantity, line.unit);
    if (cost == null) continue;
    out.push({ lineId: line.id, storeId: o.store_id as string, cost, unitPrice: o.unit_price, stale: isStale(o, today), source: o.source });
  }
  return out;
}

export function planStores(lines: ShopLine[], prices: PriceObs[], opts: { maxStores?: number | null; today?: Date } = {}): StorePlan {
  const today = opts.today ?? new Date();
  const cands = new Map(lines.map(l => [l.id, priceCandidates(l, prices, today)]));
  const priced = lines.filter(l => (cands.get(l.id) ?? []).length > 0);
  const unpriced = lines.filter(l => !(cands.get(l.id) ?? []).length).map(l => l.id);
  const cheapest = (id: string, allowed?: Set<string>) => {
    const c = (cands.get(id) ?? []).filter(a => !allowed || allowed.has(a.storeId));
    return c.length ? c.reduce((a, b) => (b.cost < a.cost ? b : a)) : null;
  };
  const cheapestTotal = priced.reduce((s, l) => s + (cheapest(l.id)?.cost ?? 0), 0);

  const storeSet = [...new Set(priced.flatMap(l => (cands.get(l.id) ?? []).map(a => a.storeId)))].sort();
  let allowed: Set<string> | undefined;
  if (opts.maxStores && opts.maxStores > 0 && storeSet.length > opts.maxStores) {
    let best: { covered: number; cost: number; set: string[] } | null = null;
    const rec = (start: number, cur: string[]) => {
      if (cur.length) {
        const a = new Set(cur); let covered = 0, cost = 0;
        for (const l of priced) { const c = cheapest(l.id, a); if (c) { covered++; cost += c.cost; } }
        if (!best || covered > best.covered || (covered === best.covered && cost < best.cost - 1e-9)) best = { covered, cost, set: [...cur] };
      }
      if (cur.length === opts.maxStores) return;
      for (let i = start; i < storeSet.length; i++) rec(i + 1, [...cur, storeSet[i]]);
    };
    rec(0, []);
    allowed = new Set((best as { set: string[] } | null)?.set ?? []);
  }
  const assignments: Assignment[] = []; const uncovered: string[] = [];
  for (const l of priced) {
    const c = cheapest(l.id, allowed);
    if (c) assignments.push(c); else uncovered.push(l.id);
  }
  const total = Math.round(assignments.reduce((s, a) => s + a.cost, 0) * 100) / 100;
  const coveredCheapest = assignments.reduce((s, a) => s + (cheapest(a.lineId)?.cost ?? 0), 0);
  return {
    assignments, unpriced, uncovered, storeIds: [...new Set(assignments.map(a => a.storeId))], total,
    extraVsCheapest: Math.round((total - coveredCheapest) * 100) / 100,
  };
}

export interface StoreBasket {
  storeId: string;
  /** nombre d'articles dont le prix est connu dans ce magasin */
  covered: number;
  total: number;
  /** total des articles couverts (jamais complété par une valeur inventée) */
  coveredTotal: number;
  /** articles sans prix connu dans ce magasin */
  missing: string[];
  hasStale: boolean;
}

/** Panier de la liste dans chaque magasin, sur les seuls articles dont le prix y est connu. */
export function basketsByStore(lines: ShopLine[], prices: PriceObs[], today = new Date()): StoreBasket[] {
  const per = new Map<string, StoreBasket>();
  const ids = [...new Set(prices.map(p => p.store_id).filter((x): x is string => !!x))];
  for (const id of ids) per.set(id, { storeId: id, covered: 0, total: lines.length, coveredTotal: 0, missing: [], hasStale: false });
  for (const l of lines) {
    const c = new Map(priceCandidates(l, prices, today).map(a => [a.storeId, a]));
    for (const b of per.values()) {
      const a = c.get(b.storeId);
      if (a) { b.covered++; b.coveredTotal = Math.round((b.coveredTotal + a.cost) * 100) / 100; b.hasStale ||= a.stale; }
      else b.missing.push(l.id);
    }
  }
  return [...per.values()].sort((a, b) => b.covered - a.covered || a.coveredTotal - b.coveredTotal);
}

/** Estimation mensuelle depuis un budget hebdomadaire (52/12 semaines par mois). */
export const weeklyToMonthly = (weekly: number) => Math.round(((weekly * 52) / 12) * 100) / 100;
