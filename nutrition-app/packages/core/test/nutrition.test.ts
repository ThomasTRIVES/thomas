import { describe, it, expect } from 'vitest';
import {
  bmrMifflin, bmrKatch, computeTargets, exerciseKcalPerDay, ageFromBirthDate,
  type PersonInput,
} from '../src';

const man: PersonInput = {
  age: 30, sex: 'male', heightCm: 180, weightKg: 80, job: 'light',
  sessionsPerWeek: 4, sport: 'strength', sessionMinutes: 60, intensity: 'moderate',
};
const woman: PersonInput = {
  age: 28, sex: 'female', heightCm: 165, weightKg: 60, job: 'sedentary',
  sessionsPerWeek: 3, sport: 'running', sessionMinutes: 45, intensity: 'moderate',
};

describe('métabolisme de base (valeurs calculées à la main)', () => {
  it('Mifflin homme 30 ans 80 kg 180 cm = 1780', () => {
    expect(bmrMifflin(man)).toBe(1780); // 800 + 1125 - 150 + 5
  });
  it('Mifflin femme 28 ans 60 kg 165 cm = 1330,25', () => {
    expect(bmrMifflin(woman)).toBeCloseTo(1330.25, 2); // 600 + 1031,25 - 140 - 161
  });
  it('Katch-McArdle 60 kg à 25 % MG = 370 + 21,6 × 45 = 1342', () => {
    expect(bmrKatch(60, 25)).toBeCloseTo(1342, 5);
  });
});

describe('dépense des séances', () => {
  it('musculation modérée 4×60 min, 80 kg : (5-1)×80×1×4/7 ≈ 182,9', () => {
    expect(exerciseKcalPerDay(man)).toBeCloseTo(182.857, 2);
  });
  it('aucun sport => 0', () => {
    expect(exerciseKcalPerDay({ ...man, sport: 'none' })).toBe(0);
  });
});

describe('objectifs', () => {
  it('maintien homme : TDEE = 1780×1,3 + 182,9 = 2496,9', () => {
    const t = computeTargets(man, 'maintenance');
    expect(t.tdee).toBe(2497);
    expect(t.kcal).toBe(2497);
    expect(t.proteinG).toBe(128); // 1,6×80
    expect(t.fatG).toBe(80);      // 1,0×80
    // glucides = (2497 - 512 - 720)/4 ≈ 316
    expect(t.carbsG).toBeGreaterThan(310);
    expect(t.carbsG).toBeLessThan(320);
  });
  it('sèche : moins de calories, plus de protéines que le maintien', () => {
    const m = computeTargets(man, 'maintenance');
    const c = computeTargets(man, 'cut');
    expect(c.kcal).toBeLessThan(m.kcal);
    expect(c.proteinG).toBeGreaterThan(m.proteinG);
    expect(c.kcal).toBeCloseTo(m.tdee * 0.78, -1);
  });
  it('prise de masse : plus de calories que le maintien', () => {
    expect(computeTargets(man, 'bulk').kcal).toBeGreaterThan(computeTargets(man, 'lean_bulk').kcal);
    expect(computeTargets(man, 'lean_bulk').kcal).toBeGreaterThan(computeTargets(man, 'maintenance').kcal);
  });
  it('les macros recomposent les calories (±3 %)', () => {
    for (const g of ['weight_loss','cut','maintenance','bulk','lean_bulk','recomp'] as const) {
      const t = computeTargets(woman, g);
      const sum = t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9;
      expect(Math.abs(sum - t.kcal) / t.kcal).toBeLessThan(0.03);
    }
  });
  it('deux profils différents => portions différentes', () => {
    expect(computeTargets(man, 'maintenance').kcal).not.toBe(computeTargets(woman, 'maintenance').kcal);
  });
  it('plancher de sécurité avec avertissement', () => {
    const tiny: PersonInput = { ...woman, weightKg: 40, heightCm: 150, age: 60, sessionsPerWeek: 0, sport: 'none' };
    const t = computeTargets(tiny, 'cut');
    expect(t.kcal).toBe(1200);
    expect(t.warnings.join(' ')).toMatch(/plancher/);
  });
  it('utilise Katch-McArdle si la masse grasse est connue', () => {
    expect(computeTargets({ ...woman, bodyFatPct: 25 }, 'maintenance').bmrMethod).toBe('katch_mcardle');
    expect(computeTargets(woman, 'maintenance').bmrMethod).toBe('mifflin_st_jeor');
  });
});

describe('modification manuelle', () => {
  it('remplace les calories et recalcule les glucides', () => {
    const t = computeTargets(man, 'maintenance', { kcal: 2200 });
    expect(t.kcal).toBe(2200);
    expect(t.overridden).toEqual(['kcal']);
    const sum = t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9;
    expect(Math.abs(sum - 2200)).toBeLessThan(10);
  });
  it('avertit si les macros manuelles ne collent pas aux calories', () => {
    const t = computeTargets(man, 'maintenance', { kcal: 2000, proteinG: 300, carbsG: 300, fatG: 100 });
    expect(t.warnings.join(' ')).toMatch(/Valeurs manuelles/);
  });
});

describe('validation', () => {
  it('rejette un poids absurde', () => {
    expect(() => computeTargets({ ...man, weightKg: 5 }, 'cut')).toThrow(/Poids/);
  });
  it('calcule l\'âge', () => {
    expect(ageFromBirthDate('1990-06-15', new Date('2026-06-14T00:00:00Z'))).toBe(35);
    expect(ageFromBirthDate('1990-06-15', new Date('2026-06-15T00:00:00Z'))).toBe(36);
  });
});
