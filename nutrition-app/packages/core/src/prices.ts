/**
 * Comparaison de prix. Aucune valeur n'est inventée : tout vient d'observations saisies
 * (ticket, saisie manuelle, source ouverte) avec leur date et leur source.
 */
import { normalizeText } from './foods';

export type Unit = 'g' | 'ml' | 'piece';
export type PriceSource = 'receipt' | 'manual' | 'open_prices' | 'catalogue' | 'estimate' | 'barcode_off';

export interface PriceObs {
  id: string;
  store_id: string | null;
  label: string;
  brand?: string | null;
  pack_qty: number;
  unit: Unit;
  price_eur: number;
  /** € par kg ou par litre (g / ml) ; € par pièce sinon */
  unit_price: number;
  promo: boolean;
  source: PriceSource;
  observed_on: string; // YYYY-MM-DD
}

export const unitFamily = (u: Unit): 'kg' | 'l' | 'piece' => (u === 'g' ? 'kg' : u === 'ml' ? 'l' : 'piece');
export const familyLabel = (f: 'kg' | 'l' | 'piece') => (f === 'kg' ? '€ / kg' : f === 'l' ? '€ / L' : '€ / pièce');

export const SOURCE_LABEL: Record<PriceSource, string> = {
  receipt: 'ticket (vérifié)', manual: 'saisi à la main', open_prices: 'communautaire (non vérifié)',
  catalogue: 'catalogue magasin', estimate: 'estimé (non vérifié)', barcode_off: 'Open Food Facts',
};
/** Seuls les prix issus d'un ticket sont considérés comme vérifiés. */
export const isVerified = (o: Pick<PriceObs, 'source'>) => o.source === 'receipt';

export function ageDays(o: Pick<PriceObs, 'observed_on'>, today = new Date()): number {
  const d = new Date(o.observed_on + 'T00:00:00Z').getTime();
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.max(0, Math.round((t - d) / 86400000));
}
export const STALE_AFTER_DAYS = 45;
export const isStale = (o: PriceObs, today = new Date()) => ageDays(o, today) > STALE_AFTER_DAYS;

/** Calcule le prix unitaire normalisé (même formule que la base de données). */
export function normalizedUnitPrice(priceEur: number, packQty: number, unit: Unit): number {
  if (!(packQty > 0)) throw new Error('Quantité du conditionnement invalide.');
  return unit === 'piece' ? priceEur / packQty : (priceEur / packQty) * 1000;
}

/** Garde la plus récente observation par (magasin, libellé normalisé, marque). */
export function latestPerStore(obs: PriceObs[]): PriceObs[] {
  const m = new Map<string, PriceObs>();
  for (const o of obs) {
    const key = `${o.store_id ?? '-'}|${normalizeText(o.label)}|${normalizeText(o.brand ?? '')}|${o.unit}`;
    const cur = m.get(key);
    if (!cur || o.observed_on > cur.observed_on) m.set(key, o);
  }
  return [...m.values()];
}

export function matches(o: Pick<PriceObs, 'label' | 'brand'>, query: string): boolean {
  const toks = normalizeText(query).split(' ').filter(Boolean);
  if (!toks.length) return true;
  const hay = normalizeText(`${o.label} ${o.brand ?? ''}`);
  return toks.every(t => hay.includes(t));
}

export interface Comparison {
  family: 'kg' | 'l' | 'piece';
  rows: Array<PriceObs & { best: boolean; stale: boolean; deltaPct: number }>;
}

/** Compare uniquement des produits de même famille d'unité (€/kg avec €/kg, etc.), triés du moins cher au plus cher. */
export function compare(obs: PriceObs[], query: string, today = new Date()): Comparison[] {
  const latest = latestPerStore(obs.filter(o => matches(o, query)));
  const out: Comparison[] = [];
  for (const fam of ['kg', 'l', 'piece'] as const) {
    const rows = latest.filter(o => unitFamily(o.unit) === fam).sort((a, b) => a.unit_price - b.unit_price);
    if (!rows.length) continue;
    const min = rows[0].unit_price;
    out.push({
      family: fam,
      rows: rows.map(o => ({
        ...o, best: o.unit_price === min, stale: isStale(o, today),
        deltaPct: min > 0 ? Math.round(((o.unit_price - min) / min) * 100) : 0,
      })),
    });
  }
  return out;
}

/** Coût d'une quantité donnée, ou null si les unités ne sont pas comparables (on n'invente rien). */
export function estimateCost(o: Pick<PriceObs, 'unit' | 'unit_price'>, qty: number, unit: Unit): number | null {
  if (o.unit !== unit || !(qty > 0)) return null;
  const c = unit === 'piece' ? o.unit_price * qty : (o.unit_price / 1000) * qty;
  return Math.round(c * 100) / 100;
}

/** Prix de référence pour un article : le moins cher parmi les dernières observations compatibles. */
export function findPriceFor(obs: PriceObs[], label: string, unit: Unit, today = new Date()): (PriceObs & { stale: boolean }) | null {
  const cands = latestPerStore(obs.filter(o => unitFamily(o.unit) === unitFamily(unit) && o.unit === unit && matches(o, label)));
  if (!cands.length) return null;
  const fresh = cands.filter(o => !isStale(o, today));
  const pool = fresh.length ? fresh : cands;
  const best = pool.reduce((a, b) => (b.unit_price < a.unit_price ? b : a));
  return { ...best, stale: isStale(best, today) };
}

export const fmtEur = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
