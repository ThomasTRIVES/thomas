import { describe, it, expect } from 'vitest';
import { compare, estimateCost, findPriceFor, normalizedUnitPrice, latestPerStore, ageDays, isVerified, type PriceObs } from '../src';

const today = new Date('2026-12-12T12:00:00Z');
let n = 0;
const obs = (o: Partial<PriceObs>): PriceObs => ({
  id: String(++n), store_id: 's1', label: 'Fromage blanc nature', brand: null, pack_qty: 500, unit: 'g', price_eur: 1.5,
  unit_price: normalizedUnitPrice(o.price_eur ?? 1.5, o.pack_qty ?? 500, o.unit ?? 'g'), promo: false, source: 'manual', observed_on: '2026-12-10', ...o,
});

describe('prix unitaire normalisé', () => {
  it('1,60 € pour 800 g = 2,00 €/kg ; 1,5 € pour 500 g = 3 €/kg', () => {
    expect(normalizedUnitPrice(1.6, 800, 'g')).toBeCloseTo(2, 6);
    expect(normalizedUnitPrice(1.5, 500, 'g')).toBeCloseTo(3, 6);
  });
  it('€/pièce : 2,4 € pour 12 oeufs = 0,20 €', () => {
    expect(normalizedUnitPrice(2.4, 12, 'piece')).toBeCloseTo(0.2, 6);
  });
  it('rejette une quantité nulle', () => { expect(() => normalizedUnitPrice(1, 0, 'g')).toThrow(); });
});

describe('comparateur', () => {
  it('compare au prix au kilo, pas au prix affiché', () => {
    const data = [
      obs({ store_id: 'lidl', price_eur: 1.5, pack_qty: 500 }),    // 3,00 €/kg
      obs({ store_id: 'carrefour', price_eur: 2.0, pack_qty: 1000 }), // 2,00 €/kg  (prix affiché plus élevé mais moins cher au kilo)
      obs({ store_id: 'gf', price_eur: 1.2, pack_qty: 200 }),       // 6,00 €/kg
    ];
    const [c] = compare(data, 'fromage blanc', today);
    expect(c.family).toBe('kg');
    expect(c.rows.map(r => r.store_id)).toEqual(['carrefour', 'lidl', 'gf']);
    expect(c.rows[0].best).toBe(true);
    expect(c.rows[1].deltaPct).toBe(50);
  });
  it('ne mélange pas les familles d\'unités', () => {
    const r = compare([obs({}), obs({ label: 'Fromage blanc nature', unit: 'ml', pack_qty: 1000, price_eur: 2 })], 'fromage blanc', today);
    expect(r.map(x => x.family).sort()).toEqual(['kg', 'l']);
  });
  it('garde la plus récente observation par magasin', () => {
    const l = latestPerStore([obs({ price_eur: 1.5, observed_on: '2026-11-01' }), obs({ price_eur: 1.8, observed_on: '2026-12-01' })]);
    expect(l).toHaveLength(1);
    expect(l[0].price_eur).toBe(1.8);
  });
  it('signale les prix anciens', () => {
    const [c] = compare([obs({ observed_on: '2026-09-01' })], 'fromage', today);
    expect(c.rows[0].stale).toBe(true);
    expect(ageDays({ observed_on: '2026-12-10' }, today)).toBe(2);
  });
  it('seul un ticket est « vérifié »', () => {
    expect(isVerified({ source: 'receipt' })).toBe(true);
    expect(isVerified({ source: 'manual' })).toBe(false);
    expect(isVerified({ source: 'estimate' })).toBe(false);
  });
});

describe('estimation du coût', () => {
  it('800 g à 2 €/kg = 1,60 €', () => { expect(estimateCost({ unit: 'g', unit_price: 2 }, 800, 'g')).toBe(1.6); });
  it('3 pièces à 0,20 € = 0,60 €', () => { expect(estimateCost({ unit: 'piece', unit_price: 0.2 }, 3, 'piece')).toBe(0.6); });
  it('unités incompatibles => null (rien d\'inventé)', () => { expect(estimateCost({ unit: 'g', unit_price: 2 }, 3, 'piece')).toBeNull(); });
  it('findPriceFor : le moins cher récent, sinon null', () => {
    const data = [obs({ store_id: 'a', price_eur: 3, pack_qty: 1000 }), obs({ store_id: 'b', price_eur: 2, pack_qty: 1000 }), obs({ store_id: 'c', price_eur: 1, pack_qty: 1000, observed_on: '2026-01-01' })];
    expect(findPriceFor(data, 'fromage blanc', 'g', today)?.store_id).toBe('b'); // le « c » est périmé
    expect(findPriceFor(data, 'saumon', 'g', today)).toBeNull();
    expect(findPriceFor(data, 'fromage blanc', 'piece', today)).toBeNull();
  });
});
