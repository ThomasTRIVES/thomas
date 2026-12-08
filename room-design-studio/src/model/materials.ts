// Bibliothèque de matériaux : appliquable aux objets compatibles (couleur + rendu)
// et aux surfaces du bâtiment (sol, murs). Données éditables : l'utilisateur ajoute
// ses propres matériaux (stockés avec la bibliothèque), sans modifier le code.

export type MatUse = 'objet' | 'sol' | 'mur';
export interface Material {
  id: string; label: string; family: string; color: string;
  finish: string;                 // rendu 3D : mat, bois, metal, tissu, laque, verre, ceramique
  floor?: string;                 // texture de sol associée (textures.ts)
  wall?: string;                  // texture murale associée
  uses: MatUse[]; custom?: boolean;
}
export const MAT_FAMILIES = ['Bois', 'Métaux', 'Pierres', 'Béton', 'Verre', 'Céramique', 'Tissus', 'Cuirs', 'Fibres naturelles', 'Plastiques', 'Peintures et enduits'];

const m = (family: string, id: string, label: string, color: string, finish: string, uses: MatUse[], extra: Partial<Material> = {}): Material => ({ id, label, family, color, finish, uses, ...extra });
const OSM: MatUse[] = ['objet', 'sol', 'mur'], O: MatUse[] = ['objet'], OS: MatUse[] = ['objet', 'sol'], OM: MatUse[] = ['objet', 'mur'];

export const MATERIALS: Material[] = [
  m('Bois', 'chene', 'Chêne', '#c9a97c', 'bois', OSM, { floor: 'parquet', wall: 'lambris' }),
  m('Bois', 'chene-clair', 'Chêne blanchi', '#dcc7a1', 'bois', OSM, { floor: 'parquet', wall: 'lambris' }),
  m('Bois', 'noyer', 'Noyer', '#5a3e2b', 'bois', OSM, { floor: 'parquet', wall: 'lambris' }),
  m('Bois', 'pin', 'Pin', '#d9b77e', 'bois', OSM, { floor: 'parquet', wall: 'lambris' }),
  m('Bois', 'hetre', 'Hêtre', '#d2a679', 'bois', OSM, { floor: 'parquet', wall: 'lambris' }),
  m('Bois', 'teck', 'Teck', '#9a6b3f', 'bois', OSM, { floor: 'parquet', wall: 'lambris' }),
  m('Bois', 'frene', 'Frêne', '#d8c3a0', 'bois', OSM, { floor: 'parquet', wall: 'lambris' }),
  m('Bois', 'bois-fonce', 'Bois foncé / wengé', '#3e2a1e', 'bois', OSM, { floor: 'parquet', wall: 'lambris' }),
  m('Métaux', 'acier', 'Acier brossé', '#a7abb0', 'metal', OM),
  m('Métaux', 'acier-noir', 'Acier noir', '#2b2b2d', 'metal', OM),
  m('Métaux', 'aluminium', 'Aluminium', '#c4c7ca', 'metal', OM),
  m('Métaux', 'laiton', 'Laiton', '#c8a14a', 'metal', OM),
  m('Métaux', 'cuivre', 'Cuivre', '#b87333', 'metal', OM),
  m('Métaux', 'chrome', 'Chrome', '#dfe3e6', 'metal', O),
  m('Pierres', 'marbre-blanc', 'Marbre blanc', '#eeebe6', 'ceramique', OSM, { floor: 'carrelage', wall: 'carrelage' }),
  m('Pierres', 'marbre-noir', 'Marbre noir', '#1f1f21', 'ceramique', OSM, { floor: 'carrelage', wall: 'carrelage' }),
  m('Pierres', 'granit', 'Granit', '#6e6a66', 'ceramique', OSM, { floor: 'carrelage', wall: 'pierre' }),
  m('Pierres', 'travertin', 'Travertin', '#d8c8a8', 'mat', OSM, { floor: 'carrelage', wall: 'pierre' }),
  m('Pierres', 'pierre-naturelle', 'Pierre naturelle', '#b8ab98', 'mat', OSM, { floor: 'carrelage', wall: 'pierre' }),
  m('Béton', 'beton-brut', 'Béton brut', '#9a958c', 'mat', OSM, { floor: 'beton', wall: 'beton' }),
  m('Béton', 'beton-cire', 'Béton ciré', '#a9a49b', 'laque', OSM, { floor: 'beton', wall: 'beton' }),
  m('Verre', 'verre-clair', 'Verre clair', '#dfeef2', 'verre', O),
  m('Verre', 'verre-fume', 'Verre fumé', '#4a4f55', 'verre', O),
  m('Verre', 'verre-depoli', 'Verre dépoli', '#e8eef0', 'mat', O),
  m('Céramique', 'ceramique-blanche', 'Céramique blanche', '#f4f4f2', 'ceramique', OSM, { floor: 'carrelage', wall: 'carrelage' }),
  m('Céramique', 'gres-cerame', 'Grès cérame', '#cfc8bb', 'ceramique', OSM, { floor: 'carrelage', wall: 'carrelage' }),
  m('Céramique', 'terre-cuite', 'Terre cuite', '#c4572b', 'ceramique', OSM, { floor: 'tomette', wall: 'brique' }),
  m('Céramique', 'zellige', 'Zellige', '#1f5f63', 'laque', OM, { wall: 'carrelage' }),
  m('Tissus', 'lin', 'Lin', '#d9cbb3', 'tissu', OM, { wall: 'papier' }),
  m('Tissus', 'coton', 'Coton', '#efe7da', 'tissu', O),
  m('Tissus', 'laine', 'Laine', '#b8a98f', 'tissu', OS, { floor: 'moquette' }),
  m('Tissus', 'velours', 'Velours', '#2f4f3a', 'tissu', O),
  m('Tissus', 'bouclette', 'Bouclette', '#eee6d6', 'tissu', O),
  m('Cuirs', 'cuir-cognac', 'Cuir cognac', '#9a5a2e', 'laque', O),
  m('Cuirs', 'cuir-noir', 'Cuir noir', '#1c1c1e', 'laque', O),
  m('Fibres naturelles', 'rotin', 'Rotin', '#c8a06a', 'bois', O),
  m('Fibres naturelles', 'bambou', 'Bambou', '#c9b27a', 'bois', OSM, { floor: 'parquet', wall: 'lambris' }),
  m('Fibres naturelles', 'jute', 'Jute / sisal', '#b59a6d', 'tissu', OS, { floor: 'moquette' }),
  m('Plastiques', 'plastique-blanc', 'Plastique blanc', '#f2f2f2', 'laque', O),
  m('Plastiques', 'plastique-noir', 'Plastique noir', '#1f1f1f', 'laque', O),
  m('Plastiques', 'vinyle', 'Vinyle', '#b89f7e', 'mat', OS, { floor: 'vinyle' }),
  m('Peintures et enduits', 'peinture-blanche', 'Peinture blanche mate', '#f1ede4', 'mat', OM, { wall: 'peinture' }),
  m('Peintures et enduits', 'peinture-satin', 'Peinture satinée', '#e9e4da', 'laque', OM, { wall: 'peinture' }),
  m('Peintures et enduits', 'enduit-chaux', 'Enduit à la chaux', '#e6dccb', 'mat', ['mur'], { wall: 'enduit' }),
  m('Peintures et enduits', 'laque-brillante', 'Laque brillante', '#ffffff', 'laque', O),
];

export const allMaterials = (custom: Material[] = []) => [...MATERIALS, ...custom];
export const materialOf = (id: string | undefined, custom: Material[] = []) => (id ? allMaterials(custom).find((x) => x.id === id) : undefined);
