import type { Engine } from './engine';
/** Registre du moteur 3D principal, utilisé par les exports/captures depuis l'interface. */
export const viewApi: { engine: Engine | null } = { engine: null };
