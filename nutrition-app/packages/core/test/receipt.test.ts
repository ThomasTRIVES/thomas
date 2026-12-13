import { describe, it, expect } from 'vitest';
import { parseReceipt, parsePack, matchStore, suggestStoreName } from '../src/receipt';

const TICKET_A = `
56 avenue Georges Clémenceau / 1 ru
FR-34000 Montpellier
Ticket de vente
Article              P.U.EUR Qté   EUR
Concombre              1,19  1   1,19 A T
   Réduction Lidl Plus          -0,34
-----------
Filet de poulet 1 kg   9,49  1   9,49 A T
Fromage blanc 0%       1,85  1   1,85 A T
Mozzarella sans OGM    0,75  3   2,25 A T
Jus de citron 100%     0,79  1   0,79 A T
Bacon fumé             1,25  1   1,25 A T
   Prix en baisse               -0,02
Lardons fumés          1,69  1   1,69 A T
Tomate cerise 250 g    0,99  1   0,99 A T
Panés au poisson       1,69  1   1,69 A T
Courgette Bio          1,99  1   1,99 A T
Prune rouge            1,19  1   1,19 A T
   Prix en baisse               -0,20
Nombre de lignes: 11
--------------------
A payer                        23,81
Carte                          23,81
code-barres .. 0888249521189682071226
2495   211896/82/82/01 07.12.26 13:30:22
Siret: 34326226218927   Code APE: 4711D
`;
const TICKET_E = `
9 place Corot
FR34000Montpellier
Ticket de vente
Article              P.U.EUR Qté   EUR
Courgette 1 kg         1,89  1   1,89 A T
Poivron rouge vrac                1,66
  0,476 kg x 3,49   EUR/kg
Banane 4 fruits        0,79  2   1,58 A T
Papier toilette        5,99  1   5,99 B
Nombre de lignes: 4
A payer                         11,12
2026 0891 797477/01/26/01 22.10.26 12:53:24
`;

describe('parsePack', () => {
  it('lit les formats du libellé', () => {
    expect(parsePack('Filet de poulet 1 kg')).toEqual({ qty: 1000, unit: 'g' });
    expect(parsePack('Tomate cerise 250 g')).toEqual({ qty: 250, unit: 'g' });
    expect(parsePack('Oignon jaune 1.5kg')).toEqual({ qty: 1500, unit: 'g' });
    expect(parsePack('Banane 4 fruits')).toEqual({ qty: 4, unit: 'piece' });
    expect(parsePack('Oeufs plein air x12')).toEqual({ qty: 12, unit: 'piece' });
    expect(parsePack('Lait 1 L')).toEqual({ qty: 1000, unit: 'ml' });
    expect(parsePack('Fromage blanc 0%')).toBeNull();
  });
});
describe('parseReceipt (Lidl)', () => {
  const r = parseReceipt(TICKET_A);
  it('reconnaît enseigne, date, heure et total', () => {
    expect(r.chain).toBe('lidl'); expect(r.date).toBe('2026-12-07'); expect(r.time).toBe('13:30'); expect(r.total).toBe(23.81);
  });
  it('lit toutes les lignes, formats et remises', () => {
    expect(r.lines).toHaveLength(11);
    const poulet = r.lines.find(l => l.label.startsWith('Filet'))!;
    expect(poulet.price).toBe(9.49); expect(poulet.packQty).toBe(1000); expect(poulet.unit).toBe('g');
    expect(r.lines.find(l => l.label === 'Mozzarella sans OGM')!.qtyBought).toBe(3);
    expect(r.lines.find(l => l.label === 'Concombre')!.discount).toBe(0.34);
    expect(r.lines.find(l => l.label === 'Fromage blanc 0%')!.packQty).toBeNull();
  });
  it('la somme des lignes recoupe le total : aucun avertissement', () => { expect(r.warnings).toEqual([]); });
  it('produit une référence stable pour détecter les doublons', () => {
    expect(r.ref).toBe(parseReceipt(TICKET_A).ref); expect(r.ref.startsWith('lidl:')).toBe(true);
  });
  it('gère le vrac au poids et marque le non-alimentaire', () => {
    const e = parseReceipt(TICKET_E);
    const v = e.lines.find(l => l.label.startsWith('Poivron'))!;
    expect(v.price).toBe(3.49); expect(v.packQty).toBe(1000); expect(v.unit).toBe('g');
    expect(e.lines.find(l => l.label.startsWith('Papier'))!.nonFood).toBe(true);
    expect(e.date).toBe('2026-10-22');
  });
  it('signale une lecture incohérente (ligne manquante)', () => {
    const bad = TICKET_A.replace('Tomate cerise 250 g    0,99  1   0,99 A T\n', '');
    expect(parseReceipt(bad).warnings.join(' ')).toMatch(/ne correspond pas au total/);
  });
});
describe('magasin', () => {
  const stores = [{ id: '1', name: 'Lidl Montpellier Corot', chain: 'lidl' }, { id: '2', name: 'Lidl Montpellier Clemenceau', chain: 'lidl' }];
  it('retrouve le magasin par l\'adresse', () => {
    expect(matchStore('9 place Corot FR34000Montpellier', 'lidl', stores)?.id).toBe('1');
    expect(matchStore('56 avenue Georges Clémenceau / 1 ru FR-34000 Montpellier', 'lidl', stores)?.id).toBe('2');
    expect(matchStore('12 rue inconnue Nîmes', 'lidl', stores)).toBeNull();
  });
  it('propose un nom pour un nouveau magasin', () => {
    expect(suggestStoreName('307, route de Gray 21850 ST APPOLINAIRE', 'lidl')).toMatch(/^Lidl/);
  });
});

describe('texte OCR bruité (sortie réelle du moteur de lecture)', () => {
  const OCR = `56 avenue Georges Clémenceau / 1 ru
FR-34000 Montpellier
Ticket de vente
Article            P.U.EUR Qté EUR
Concombre            1,19 1  1,19AT
Réduction Lidl Plus         -0,34
Filet de poulet 1 kg 9,49 1  9,49AT
Mozzarella sans 0GM 0,75 3 2,25 AT
Jus de citron 100% 0,79 1  O,79AT
Lardons fumés        1,69 1 1,690 AT
Tomate cerise 250 g 60,99 1  60,99AT
Nombre de lignes: 5
A payer                    23,81
code-barres .. 0888249521189682071226
2495  211896/82/82/01 07.12.26 13:30:22`;
  const r = parseReceipt(OCR);
  it('absorbe les drapeaux collés, le O pour 0 et le 0 parasite', () => {
    expect(r.lines.map(l => l.price)).toEqual([1.19, 9.49, 0.75, 0.79, 1.69, 60.99]);
  });
  it('signale la ligne suspecte et l\'écart avec le total', () => {
    expect(r.lines[5].doubt).toMatch(/élevé/); expect(r.warnings.join(' ')).toMatch(/ne correspond pas/);
  });
});
