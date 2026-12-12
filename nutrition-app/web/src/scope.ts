/** Espace de travail : mes données personnelles OU un foyer. Les deux ne se mélangent jamais. */
export type Scope =
  | { kind: 'user'; id: string; name: string }
  | { kind: 'household'; id: string; name: string };

export const scopeCols = (s: Scope) =>
  s.kind === 'user' ? { owner_user_id: s.id, household_id: null } : { owner_user_id: null, household_id: s.id };

/** Ajoute le filtre de portée à une requête Supabase (typage volontairement lâche : évite une récursion de types). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function withScope(q: any, s: Scope): any {
  return s.kind === 'user' ? q.eq('owner_user_id', s.id).is('household_id', null) : q.eq('household_id', s.id).is('owner_user_id', null);
}

export const scopeKey = (s: Scope) => `${s.kind}:${s.id}`;
