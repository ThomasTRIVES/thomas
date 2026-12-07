import type { OpeningKind } from './types';
export const OPENING_LABEL: Record<OpeningKind, string> = { door: 'Porte', window: 'Fenêtre', radiator: 'Radiateur', outlet: 'Prise', switch: 'Interrupteur' };
/** Valeurs par défaut [u, v (bas depuis le sol), largeur, hauteur] en cm — toujours marquées « estimées » tant que l'utilisateur ne les a pas confirmées. */
export const OPENING_DEFAULT: Record<OpeningKind, [number, number, number, number]> = { door: [0, 0, 83, 204], window: [0, 100, 120, 125], radiator: [0, 15, 80, 60], outlet: [0, 30, 8, 8], switch: [0, 105, 8, 8] };
