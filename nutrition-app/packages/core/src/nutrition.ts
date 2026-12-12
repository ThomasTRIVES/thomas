/**
 * Moteur de calcul nutritionnel de Tablée.
 *
 * IMPORTANT : ce sont des ESTIMATIONS issues d'équations publiées, pas des
 * prescriptions médicales. Chaque étape est documentée dans METHOD_NOTES et
 * affichée dans l'application (page « Méthode »).
 */

export type Sex = 'male' | 'female'; // sexe utilisé pour les équations uniquement
export type JobActivity = 'sedentary' | 'light' | 'moderate' | 'heavy';
export type Intensity = 'low' | 'moderate' | 'high';
export type SportType =
  | 'none' | 'strength' | 'running' | 'cycling' | 'swimming'
  | 'team_sport' | 'walking' | 'hiit' | 'other';
export type GoalType =
  | 'weight_loss' | 'cut' | 'maintenance' | 'bulk' | 'lean_bulk' | 'recomp';

export interface PersonInput {
  age: number;
  sex: Sex;
  heightCm: number;
  weightKg: number;
  bodyFatPct?: number | null;
  job: JobActivity;
  sessionsPerWeek: number;
  sport: SportType;
  sessionMinutes: number;
  intensity: Intensity;
}

export interface Overrides {
  kcal?: number | null;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
}

export interface Targets {
  bmr: number;
  bmrMethod: 'mifflin_st_jeor' | 'katch_mcardle';
  neat: number;      // dépense hors sport (métier / quotidien)
  exercise: number;  // dépense moyenne quotidienne due aux séances
  tdee: number;
  goalAdjustmentPct: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  overridden: Array<'kcal' | 'proteinG' | 'carbsG' | 'fatG'>;
  warnings: string[];
}

export const METHOD_NOTES = [
  'Métabolisme de base : équation de Mifflin-St Jeor (1990) ; Katch-McArdle si le % de masse grasse est renseigné.',
  'Dépense hors sport = métabolisme de base × facteur du métier (1,2 sédentaire ; 1,3 léger ; 1,4 modéré ; 1,5 physique).',
  'Dépense des séances = (MET − 1) × poids × durée, moyennée sur 7 jours. MET indicatifs du Compendium of Physical Activities.',
  "Calories cibles = dépense totale ajustée selon l'objectif (de −22 % en sèche à +12 % en prise de masse).",
  'Protéines : 1,6 à 2,2 g/kg selon l\'objectif. Lipides : 0,9 à 1,0 g/kg. Glucides : le reste des calories.',
  'Ce sont des estimations. Elles ne remplacent pas l\'avis d\'un professionnel de santé.',
];

const ROUND = (n: number) => Math.round(n);

export function bmrMifflin(p: Pick<PersonInput, 'sex' | 'weightKg' | 'heightCm' | 'age'>): number {
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  return base + (p.sex === 'male' ? 5 : -161);
}

export function bmrKatch(weightKg: number, bodyFatPct: number): number {
  const lean = weightKg * (1 - bodyFatPct / 100);
  return 370 + 21.6 * lean;
}

export const JOB_FACTOR: Record<JobActivity, number> = {
  sedentary: 1.2, light: 1.3, moderate: 1.4, heavy: 1.5,
};

/** MET indicatifs par sport et intensité. */
export const SPORT_MET: Record<SportType, Record<Intensity, number>> = {
  none:       { low: 1, moderate: 1, high: 1 },
  strength:   { low: 3.5, moderate: 5, high: 6 },
  running:    { low: 8, moderate: 10, high: 12 },
  cycling:    { low: 5.5, moderate: 8, high: 11 },
  swimming:   { low: 5.8, moderate: 8, high: 10 },
  team_sport: { low: 5, moderate: 7, high: 9 },
  walking:    { low: 2.8, moderate: 3.8, high: 5 },
  hiit:       { low: 6, moderate: 8, high: 10 },
  other:      { low: 4, moderate: 6, high: 8 },
};

export function exerciseKcalPerDay(p: Pick<PersonInput, 'sport' | 'intensity' | 'weightKg' | 'sessionsPerWeek' | 'sessionMinutes'>): number {
  if (p.sport === 'none' || p.sessionsPerWeek <= 0 || p.sessionMinutes <= 0) return 0;
  const met = SPORT_MET[p.sport][p.intensity];
  const perSession = (met - 1) * p.weightKg * (p.sessionMinutes / 60);
  return (perSession * p.sessionsPerWeek) / 7;
}

export interface GoalRule {
  adjustmentPct: number;      // écart par rapport à la dépense
  proteinPerKg: number;
  fatPerKg: number;
  label: string;
}

export const GOAL_RULES: Record<GoalType, GoalRule> = {
  weight_loss: { adjustmentPct: -0.15, proteinPerKg: 1.8, fatPerKg: 0.9, label: 'Perte de poids' },
  cut:         { adjustmentPct: -0.22, proteinPerKg: 2.2, fatPerKg: 0.8, label: 'Sèche' },
  maintenance: { adjustmentPct: 0,     proteinPerKg: 1.6, fatPerKg: 1.0, label: 'Maintien' },
  lean_bulk:   { adjustmentPct: 0.07,  proteinPerKg: 1.8, fatPerKg: 1.0, label: 'Prise de masse contrôlée' },
  bulk:        { adjustmentPct: 0.12,  proteinPerKg: 1.8, fatPerKg: 1.0, label: 'Prise de masse' },
  recomp:      { adjustmentPct: -0.05, proteinPerKg: 2.0, fatPerKg: 0.9, label: 'Recomposition corporelle' },
};

/** Planchers de sécurité (avertissement + relèvement), pas un avis médical. */
const KCAL_FLOOR: Record<Sex, number> = { male: 1500, female: 1200 };

export function validateInput(p: PersonInput): string[] {
  const errs: string[] = [];
  if (!(p.age >= 15 && p.age <= 100)) errs.push('Âge hors plage (15–100).');
  if (!(p.heightCm >= 120 && p.heightCm <= 230)) errs.push('Taille hors plage (120–230 cm).');
  if (!(p.weightKg >= 30 && p.weightKg <= 300)) errs.push('Poids hors plage (30–300 kg).');
  if (p.bodyFatPct != null && !(p.bodyFatPct >= 3 && p.bodyFatPct <= 60)) errs.push('Masse grasse hors plage (3–60 %).');
  if (!(p.sessionsPerWeek >= 0 && p.sessionsPerWeek <= 14)) errs.push('Séances par semaine hors plage (0–14).');
  if (!(p.sessionMinutes >= 0 && p.sessionMinutes <= 300)) errs.push('Durée de séance hors plage (0–300 min).');
  return errs;
}

export function computeTargets(p: PersonInput, goal: GoalType, overrides: Overrides = {}): Targets {
  const errs = validateInput(p);
  if (errs.length) throw new Error(errs.join(' '));

  const warnings: string[] = [];
  const useKatch = p.bodyFatPct != null;
  const bmr = useKatch ? bmrKatch(p.weightKg, p.bodyFatPct as number) : bmrMifflin(p);
  const neat = bmr * JOB_FACTOR[p.job];
  const exercise = exerciseKcalPerDay(p);
  const tdee = neat + exercise;

  const rule = GOAL_RULES[goal];
  let kcal = tdee * (1 + rule.adjustmentPct);
  const floor = KCAL_FLOOR[p.sex];
  if (kcal < floor) {
    warnings.push(`Objectif relevé au plancher de sécurité de ${floor} kcal/jour : un apport plus bas doit être encadré par un professionnel.`);
    kcal = floor;
  }
  if (kcal < bmr * 0.9 && kcal >= floor) {
    warnings.push('Apport nettement inférieur au métabolisme de base : à surveiller et à limiter dans le temps.');
  }

  let proteinG = rule.proteinPerKg * p.weightKg;
  let fatG = rule.fatPerKg * p.weightKg;
  // Garde-fou : protéines + lipides ne doivent pas dépasser 85 % des calories.
  const pfKcal = proteinG * 4 + fatG * 9;
  if (pfKcal > kcal * 0.85) {
    const scale = (kcal * 0.85) / pfKcal;
    proteinG *= scale;
    fatG *= scale;
    warnings.push('Protéines et lipides réduits pour laisser de la place aux glucides.');
  }
  let carbsG = Math.max(0, (kcal - proteinG * 4 - fatG * 9) / 4);

  const overridden: Targets['overridden'] = [];
  if (overrides.kcal != null) { kcal = overrides.kcal; overridden.push('kcal'); }
  if (overrides.proteinG != null) { proteinG = overrides.proteinG; overridden.push('proteinG'); }
  if (overrides.fatG != null) { fatG = overrides.fatG; overridden.push('fatG'); }
  if (overrides.carbsG != null) { carbsG = overrides.carbsG; overridden.push('carbsG'); }
  // Si l'utilisateur fixe les calories mais pas les glucides, on recalcule les glucides.
  if (overrides.kcal != null && overrides.carbsG == null) {
    carbsG = Math.max(0, (kcal - proteinG * 4 - fatG * 9) / 4);
  }
  if (overridden.length) {
    const sum = proteinG * 4 + carbsG * 4 + fatG * 9;
    if (Math.abs(sum - kcal) > Math.max(60, kcal * 0.05)) {
      warnings.push(`Valeurs manuelles : les macros totalisent ${ROUND(sum)} kcal pour un objectif de ${ROUND(kcal)} kcal.`);
    }
  }

  return {
    bmr: ROUND(bmr),
    bmrMethod: useKatch ? 'katch_mcardle' : 'mifflin_st_jeor',
    neat: ROUND(neat),
    exercise: ROUND(exercise),
    tdee: ROUND(tdee),
    goalAdjustmentPct: rule.adjustmentPct,
    kcal: ROUND(kcal),
    proteinG: ROUND(proteinG),
    carbsG: ROUND(carbsG),
    fatG: ROUND(fatG),
    overridden,
    warnings,
  };
}

export function ageFromBirthDate(birthDate: string, today = new Date()): number {
  const b = new Date(birthDate);
  let age = today.getUTCFullYear() - b.getUTCFullYear();
  const m = today.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && today.getUTCDate() < b.getUTCDate())) age--;
  return age;
}
