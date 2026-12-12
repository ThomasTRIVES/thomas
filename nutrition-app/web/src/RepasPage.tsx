import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  generatePlan, needsFor, planStores, recipeNutrition, searchFoods, shoppingGap, suggestDeductions,
  type Food, type PlanResult, type RecipeIngredient, type Slot as PSlot, type StockItem, type Unit,
} from '@tablee/core';
import { usePrices } from './StoresAndPrices';
import { supabase } from './supabase';
import { loadCatalogue, fmt } from './catalogue';
import { scopeCols, withScope, type Scope } from './scope';

interface Recipe { id: string; title: string; servings: number; instructions: string | null; ings: RecipeIngredient[] }
interface Meal { id: string; planned_on: string; slot: Slot; recipe_id: string | null; label: string; servings: number; status: 'planned' | 'cooked' }
type Slot = 'breakfast' | 'lunch' | 'snack' | 'dinner';
const SLOTS: Array<[Slot, string]> = [['breakfast', 'Petit-déj'], ['lunch', 'Déjeuner'], ['snack', 'Collation'], ['dinner', 'Dîner']];
const UNIT_LABEL: Record<Unit, string> = { g: 'g', ml: 'mL', piece: 'pièce(s)' };
const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function mondayOf(offsetWeeks: number): Date {
  const d = new Date(); d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offsetWeeks * 7);
  return d;
}
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

type Msg = { kind: 'ok' | 'err'; text: string } | null;

function useRepasData(scope: Scope, weekStart: string, weekEnd: string) {
  const [foods, setFoods] = useState<Map<number, Food>>(new Map());
  const [foodList, setFoodList] = useState<Food[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [stock, setStock] = useState<StockItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { loadCatalogue().then(c => { setFoodList(c.foods); setFoods(new Map(c.foods.map(f => [f.code, f]))); }).catch(() => {}); }, []);

  const reload = useCallback(async () => {
    const [r, i, m, s] = await Promise.all([
      withScope(supabase.from('recipes').select('*').is('archived_at', null), scope).order('title'),
      withScope(supabase.from('recipe_ingredients').select('*'), scope).order('created_at'),
      withScope(supabase.from('meal_plan').select('*').gte('planned_on', weekStart).lte('planned_on', weekEnd), scope).order('created_at'),
      withScope(supabase.from('inventory_items').select('id,label,food_code,quantity,unit,expires_on').is('archived_at', null).gt('quantity', 0), scope),
    ]);
    const err = r.error ?? i.error ?? m.error ?? s.error;
    if (err) { setError(`${err.message}. As-tu appliqué la migration 0003 ?`); return; }
    setError(null);
    const byRecipe = new Map<string, RecipeIngredient[]>();
    for (const x of (i.data ?? []) as any[]) {
      const l = byRecipe.get(x.recipe_id) ?? [];
      l.push({ id: x.id, label: x.label, food_code: x.food_code, quantity: Number(x.quantity), unit: x.unit });
      byRecipe.set(x.recipe_id, l);
    }
    setRecipes(((r.data ?? []) as any[]).map(x => ({ id: x.id, title: x.title, servings: Number(x.servings), instructions: x.instructions, ings: byRecipe.get(x.id) ?? [] })));
    setMeals(((m.data ?? []) as any[]).map(x => ({ ...x, servings: Number(x.servings) })));
    setStock(((s.data ?? []) as any[]).map(x => ({ ...x, quantity: Number(x.quantity) })));
  }, [scope, weekStart, weekEnd]);
  useEffect(() => { reload(); }, [reload]);
  return { foods, foodList, recipes, meals, stock, error, reload };
}

export function RepasPage({ scope }: { scope: Scope }) {
  const [sub, setSub] = useState<'week' | 'recipes'>('week');
  const [weekOffset, setWeekOffset] = useState(0);
  const monday = useMemo(() => mondayOf(weekOffset), [weekOffset]);
  const d = useRepasData(scope, ymd(monday), ymd(addDays(monday, 6)));
  return (
    <div className="stack">
      <h2>Repas · {scope.kind === 'user' ? 'perso' : scope.name}</h2>
      <div className="chips" role="tablist">
        <button role="tab" aria-selected={sub === 'week'} className={sub === 'week' ? 'chip on' : 'chip'} onClick={() => setSub('week')}>Semaine</button>
        <button role="tab" aria-selected={sub === 'recipes'} className={sub === 'recipes' ? 'chip on' : 'chip'} onClick={() => setSub('recipes')}>Recettes</button>
      </div>
      {d.error && <p className="error" role="alert">{d.error}</p>}
      {sub === 'week' && <WeekPanel scope={scope} monday={monday} offset={weekOffset} setOffset={setWeekOffset} d={d} />}
      {sub === 'recipes' && <RecipesPanel scope={scope} d={d} />}
    </div>
  );
}
type Data = ReturnType<typeof useRepasData>;

function MacroLine({ recipe, foods }: { recipe: Recipe; foods: Map<number, Food> }) {
  const n = recipeNutrition(recipe.ings, foods, recipe.servings);
  return (
    <span className="muted small">
      {fmt(n.perServing.kcal, 0)} kcal · P {fmt(n.perServing.proteinG)} · G {fmt(n.perServing.carbsG)} · L {fmt(n.perServing.fatG)} / portion
      {!n.complete && <span className="badge warn" title={[...n.notComputed, ...n.incomplete].join(', ')}>incomplet</span>}
    </span>
  );
}

/* ------------------------------------------------------------------ Semaine */
function WeekPanel({ scope, monday, offset, setOffset, d }: { scope: Scope; monday: Date; offset: number; setOffset: (n: number) => void; d: Data }) {
  const [msg, setMsg] = useState<Msg>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [cooking, setCooking] = useState<Meal | null>(null);
  const [gapBusy, setGapBusy] = useState(false);
  const [genOpen, setGenOpen] = useState(false);
  const { prices } = usePrices(scope);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const recipeById = useMemo(() => new Map(d.recipes.map(r => [r.id, r])), [d.recipes]);

  async function removeMeal(m: Meal) {
    const { error } = await supabase.from('meal_plan').delete().eq('id', m.id);
    if (error) setMsg({ kind: 'err', text: error.message }); else d.reload();
  }

  async function addGapToShopping() {
    setGapBusy(true); setMsg(null);
    try {
      const needs = d.meals.filter(m => m.status === 'planned' && m.recipe_id && recipeById.get(m.recipe_id))
        .flatMap(m => { const r = recipeById.get(m.recipe_id!)!; return needsFor(r.ings, r.servings, m.servings); });
      const gap = shoppingGap(needs, d.stock);
      if (!gap.length) { setMsg({ kind: 'ok', text: 'Rien à acheter : le frigo couvre les repas planifiés.' }); return; }
      const found = await withScope(supabase.from('shopping_lists').select('id').eq('status', 'open'), scope).order('created_at').limit(1);
      let id = found.data?.[0]?.id as string | undefined;
      if (!id) {
        const ins = await supabase.from('shopping_lists').insert({ ...scopeCols(scope), name: 'Courses' }).select('id').single();
        if (ins.error) throw ins.error; id = ins.data.id;
      }
      // magasin le moins cher pour chaque article, d'après les prix déjà saisis (jamais deviné)
      const sp = planStores(gap.map((g, i) => ({ id: String(i), label: g.label, unit: g.unit, quantity: g.missing })), prices);
      const asg = new Map(sp.assignments.map(a => [a.lineId, a]));
      const { error } = await supabase.from('shopping_items').insert(gap.map((g, i) => ({
        list_id: id, label: g.label, food_code: g.food_code, quantity: g.missing, unit: g.unit,
        store_id: asg.get(String(i))?.storeId ?? null, est_price: asg.get(String(i))?.cost ?? null,
      })));
      if (error) throw error;
      setMsg({ kind: 'ok', text: `${gap.length} article(s) ajouté(s) à la liste de courses. ${sp.assignments.length} ont déjà leur magasin le moins cher ; ${sp.unpriced.length} sans prix connu.` });
    } catch (e: any) { setMsg({ kind: 'err', text: e.message ?? String(e) }); } finally { setGapBusy(false); }
  }

  const label = `${monday.getDate()}/${monday.getMonth() + 1} → ${addDays(monday, 6).getDate()}/${addDays(monday, 6).getMonth() + 1}`;
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', display: 'flex', alignItems: 'center' }}>
        <button className="chip" onClick={() => setOffset(offset - 1)} aria-label="Semaine précédente">‹</button>
        <strong>{offset === 0 ? 'Cette semaine' : 'Semaine'} · {label}</strong>
        <button className="chip" onClick={() => setOffset(offset + 1)} aria-label="Semaine suivante">›</button>
      </div>
      <button onClick={() => setGenOpen(true)}>✨ Générer la semaine</button>
      <button onClick={addGapToShopping} disabled={gapBusy}>Ajouter les manquants aux courses</button>
      <p className="muted small">Compare les repas planifiés avec le frigo ; seuls les produits manquants sont ajoutés.</p>
      {msg && <p className={msg.kind === 'err' ? 'error' : 'ok'} role="status">{msg.text}</p>}

      {days.map((day, idx) => {
        const key = ymd(day);
        const dm = d.meals.filter(m => m.planned_on === key);
        let kcal = 0, partial = false;
        for (const m of dm) {
          const r = m.recipe_id ? recipeById.get(m.recipe_id) : null;
          if (!r) { partial = true; continue; }
          const n = recipeNutrition(r.ings, d.foods, r.servings);
          kcal += n.perServing.kcal * m.servings; if (!n.complete) partial = true;
        }
        return (
          <section key={key} className="card stack">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <strong>{DAYS[idx]} {day.getDate()}/{day.getMonth() + 1}</strong>
              {dm.length > 0 && <span className="muted small">≈ {fmt(kcal, 0)} kcal prévues{partial ? ' (partiel)' : ''}</span>}
            </div>
            {dm.map(m => {
              const r = m.recipe_id ? recipeById.get(m.recipe_id) : null;
              return (
                <div key={m.id} className={m.status === 'cooked' ? 'sitem done' : 'sitem'}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span><span className="badge">{SLOTS.find(s => s[0] === m.slot)?.[1]}</span> <strong>{m.label}</strong>
                      <span className="muted small"> · {fmt(m.servings, 2)} portion(s)</span></span>
                    {m.status === 'cooked' ? <span className="badge ok-badge">préparé ✓</span> : null}
                  </div>
                  {r && <MacroLine recipe={r} foods={d.foods} />}
                  {m.status === 'planned' && (
                    <div className="chips">
                      <button className="chip" onClick={() => setCooking(m)}>Préparer</button>
                      <button className="chip" onClick={() => removeMeal(m)}>Retirer</button>
                    </div>
                  )}
                </div>
              );
            })}
            {adding === key
              ? <AddMeal date={key} recipes={d.recipes} onClose={() => setAdding(null)} scope={scope}
                  onAdded={() => { setAdding(null); d.reload(); }} onError={t => setMsg({ kind: 'err', text: t })} />
              : <button className="chip" onClick={() => setAdding(key)}>+ Repas</button>}
          </section>
        );
      })}
      {genOpen && <GenerateSheet scope={scope} d={d} days={days.map(ymd)} onClose={() => setGenOpen(false)}
        onDone={t => { setGenOpen(false); setMsg({ kind: 'ok', text: t }); d.reload(); }} />}
      {cooking && <CookSheet meal={cooking} recipe={cooking.recipe_id ? recipeById.get(cooking.recipe_id) ?? null : null} stock={d.stock}
        onClose={() => setCooking(null)} onDone={t => { setCooking(null); setMsg({ kind: 'ok', text: t }); d.reload(); }} />}
    </>
  );
}

function AddMeal({ date, recipes, scope, onClose, onAdded, onError }: {
  date: string; recipes: Recipe[]; scope: Scope; onClose: () => void; onAdded: () => void; onError: (t: string) => void;
}) {
  const [slot, setSlot] = useState<Slot>('dinner');
  const [recipeId, setRecipeId] = useState('');
  const [label, setLabel] = useState('');
  const [servings, setServings] = useState('2');
  const r = recipes.find(x => x.id === recipeId);
  useEffect(() => { if (r) setServings(String(r.servings)); }, [r]);
  async function save() {
    const name = r ? r.title : label.trim();
    if (!name) return onError('Choisis une recette ou écris un nom.');
    const s = Number(servings.replace(',', '.'));
    if (!(s > 0)) return onError('Nombre de portions invalide.');
    const { error } = await supabase.from('meal_plan').insert({ ...scopeCols(scope), planned_on: date, slot, recipe_id: r?.id ?? null, label: name, servings: s });
    if (error) onError(error.message); else onAdded();
  }
  return (
    <div className="stack">
      <select value={slot} onChange={e => setSlot(e.target.value as Slot)} aria-label="Moment">{SLOTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      <select value={recipeId} onChange={e => setRecipeId(e.target.value)} aria-label="Recette">
        <option value="">— repas libre (sans recette) —</option>
        {recipes.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
      </select>
      {!r && <input value={label} onChange={e => setLabel(e.target.value)} placeholder="Nom du repas (ex. Restaurant)" aria-label="Nom du repas" />}
      <label className="small muted">Portions <input inputMode="decimal" value={servings} onChange={e => setServings(e.target.value)} style={{ width: 80 }} /></label>
      <div className="chips"><button onClick={save}>Ajouter</button><button className="chip" onClick={onClose}>Annuler</button></div>
    </div>
  );
}

function CookSheet({ meal, recipe, stock, onClose, onDone }: {
  meal: Meal; recipe: Recipe | null; stock: StockItem[]; onClose: () => void; onDone: (t: string) => void;
}) {
  const sugg = useMemo(() => recipe ? suggestDeductions(needsFor(recipe.ings, recipe.servings, meal.servings), stock) : [], [recipe, meal, stock]);
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(sugg.map(s => [s.ingredient.id, s.deduct > 0])));
  const [qty, setQty] = useState<Record<string, string>>(() => Object.fromEntries(sugg.map(s => [s.ingredient.id, String(s.deduct)])));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function confirm() {
    const deductions = sugg.filter(s => s.item && on[s.ingredient.id]).map(s => ({ item_id: s.item!.id, qty: Number(String(qty[s.ingredient.id]).replace(',', '.')) }));
    if (deductions.some(x => !(x.qty > 0))) { setErr('Quantité invalide.'); return; }
    setBusy(true); setErr(null);
    const { data, error } = await supabase.rpc('confirm_cook', { p_meal: meal.id, p_deductions: deductions });
    setBusy(false);
    if (error) { setErr(error.message.includes('insufficient stock') ? 'Stock insuffisant pour une des quantités : rien n\'a été modifié.' : error.message); return; }
    onDone(`« ${meal.label} » préparé. ${data} produit(s) déduit(s) du frigo.`);
  }
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet stack" role="dialog" aria-modal="true" aria-label="Préparer le repas" onClick={e => e.stopPropagation()}>
        <h3>Préparer : {meal.label}</h3>
        {!recipe && <p className="muted">Repas sans recette : rien à déduire du frigo.</p>}
        {recipe && <p className="muted small">Rien n'est retiré du frigo sans ta validation. Décoche ou ajuste ce qui ne correspond pas à ce que tu as réellement utilisé.</p>}
        {sugg.map(s => (
          <div key={s.ingredient.id} className="sitem">
            <strong>{s.ingredient.label}</strong>
            <span className="muted small">besoin : {fmt(s.needed, 1)} {UNIT_LABEL[s.ingredient.unit]}</span>
            {s.item ? (
              <label className="small">
                <input type="checkbox" checked={!!on[s.ingredient.id]} onChange={e => setOn({ ...on, [s.ingredient.id]: e.target.checked })} />{' '}
                Déduire de « {s.item.label} » (reste {fmt(s.item.quantity, 1)} {UNIT_LABEL[s.item.unit]}){' '}
                <input inputMode="decimal" style={{ width: 80 }} value={qty[s.ingredient.id]} onChange={e => setQty({ ...qty, [s.ingredient.id]: e.target.value })} aria-label={`Quantité à déduire pour ${s.ingredient.label}`} />
              </label>
            ) : <span className="badge warn">pas dans le frigo</span>}
            {s.missing > 0 && s.item && <span className="badge warn">il manque {fmt(s.missing, 1)} {UNIT_LABEL[s.ingredient.unit]}</span>}
          </div>
        ))}
        {err && <p className="error" role="alert">{err}</p>}
        <div className="chips">
          <button onClick={confirm} disabled={busy}>{recipe ? 'Valider et déduire' : 'Marquer préparé'}</button>
          <button className="chip" onClick={onClose}>Annuler</button>
        </div>
      </section>
    </div>
  );
}


/* --------------------------------------------------------- Génération auto */
function GenerateSheet({ scope, d, days, onClose, onDone }: { scope: Scope; d: Data; days: string[]; onClose: () => void; onDone: (t: string) => void }) {
  const [persons, setPersons] = useState(scope.kind === 'household' ? '2' : '1');
  const [slots, setSlots] = useState<Record<string, boolean>>({ lunch: true, dinner: true, breakfast: false, snack: false });
  const [res, setRes] = useState<PlanResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string>('');
  const todayKey = ymd(new Date());

  async function compute() {
    setErr(null); setRes(null);
    const { data: auth } = await supabase.auth.getSession();
    const uid = auth.session?.user.id;
    const t = await supabase.from('nutrition_targets').select('computed, kcal_override, protein_override').eq('user_id', uid ?? '').maybeSingle();
    if (t.error) { setErr(t.error.message); return; }
    const c: any = t.data?.computed ?? {};
    const kcal = t.data?.kcal_override ?? c.kcal, prot = t.data?.protein_override ?? c.proteinG;
    if (!(kcal > 0)) { setErr('Pas de cible calorique : remplis ton profil (Plus → Profil) puis enregistre.'); return; }
    // exclusions : mes interdits/non aimés (+ ceux des membres du foyer qui partagent leurs données, pour un repas commun)
    let q = supabase.from('food_preferences').select('label, kind, user_id').in('kind', ['forbidden', 'dislike']);
    if (scope.kind === 'user' && uid) q = q.eq('user_id', uid);
    const pr = await q;
    if (pr.error) { setErr(pr.error.message); return; }
    const exclude = (pr.data ?? []).map((x: any) => x.label as string);
    const occupied = new Set(d.meals.map(m => `${m.planned_on}|${m.slot}`));
    try {
      const plan = generatePlan({
        recipes: d.recipes.map(r => { const n = recipeNutrition(r.ings, d.foods, r.servings); return { id: r.id, title: r.title, servings: r.servings, ings: r.ings, perServing: { kcal: n.perServing.kcal, proteinG: n.perServing.proteinG, carbsG: n.perServing.carbsG, fatG: n.perServing.fatG, fiberG: 0, sugarsG: 0, satFatG: 0, saltG: 0 }, complete: n.complete }; }),
        stock: d.stock, dates: days.filter(x => x >= todayKey), slots: SLOTS.map(s => s[0]).filter(k => slots[k]) as PSlot[],
        persons: Number(persons), target: { kcal: Number(kcal), proteinG: Number(prot) || 0 }, exclude, occupied, today: todayKey,
      });
      setRes(plan);
      setInfo(`Cible utilisée : ${kcal} kcal / jour par personne${exclude.length ? ` · aliments écartés : ${exclude.join(', ')}` : ' · aucun aliment interdit enregistré'}.`);
    } catch (e: any) { setErr(e.message ?? String(e)); }
  }
  async function apply() {
    if (!res?.proposals.length) return;
    setBusy(true);
    const { error } = await supabase.from('meal_plan').insert(res.proposals.map(p => ({
      ...scopeCols(scope), planned_on: p.date, slot: p.slot, recipe_id: p.recipeId, label: p.title, servings: p.servings,
    })));
    setBusy(false);
    if (error) setErr(error.message); else onDone(`${res.proposals.length} repas ajoutés au planning. Tu peux en retirer ou en changer.`);
  }
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet stack" role="dialog" aria-modal="true" aria-label="Générer la semaine" onClick={e => e.stopPropagation()}>
        <h3>Générer la semaine</h3>
        <p className="muted small">Choisit parmi tes recettes, adapte les portions à ta cible et privilégie ce que tu as déjà au frigo. Les créneaux déjà remplis ne sont pas touchés. Rien n'est enregistré avant ta validation.</p>
        <label className="small">Personnes qui mangent <select value={persons} onChange={e => setPersons(e.target.value)}><option>1</option><option>2</option><option>3</option><option>4</option></select></label>
        <div className="chips">{SLOTS.map(([k, l]) => (
          <label key={k} className="small"><input type="checkbox" checked={slots[k]} onChange={e => setSlots({ ...slots, [k]: e.target.checked })} /> {l}</label>))}</div>
        <button onClick={compute}>Proposer un planning</button>
        {err && <p className="error" role="alert">{err}</p>}
        {res && (
          <div className="stack">
            <p className="muted small">{info}</p>
            {res.warnings.map(w => <p key={w} className="badge warn">{w}</p>)}
            {res.proposals.map(p => (
              <div key={p.date + p.slot} className="sitem">
                <strong>{p.date.slice(8)}/{p.date.slice(5, 7)} · {SLOTS.find(s => s[0] === p.slot)?.[1]} — {p.title}</strong>
                <span className="muted small">{fmt(p.servings, 2)} portion(s). {p.reasons.join(' · ')}</span>
              </div>))}
            {res.skipped.length > 0 && <details><summary className="muted small">{res.skipped.length} recette(s) écartée(s)</summary>
              <ul>{res.skipped.map(s => <li key={s.title} className="small">{s.title} : {s.reason}</li>)}</ul></details>}
            <p className="muted small">L'exclusion se fait sur le nom des ingrédients : vérifie toi-même les allergies graves.</p>
            <button onClick={apply} disabled={busy || !res.proposals.length}>Ajouter ces {res.proposals.length} repas</button>
          </div>)}
        <button className="chip" onClick={onClose}>Fermer</button>
      </section>
    </div>
  );
}

/* ----------------------------------------------------------------- Recettes */
interface DraftIng { key: number; label: string; food_code: number | null; qty: string; unit: Unit }

function RecipesPanel({ scope, d }: { scope: Scope; d: Data }) {
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [open, setOpen] = useState<string | null>(null);

  async function archive(r: Recipe) {
    if (!confirm(`Retirer « ${r.title} » ? Les repas déjà planifiés sont conservés.`)) return;
    const { error } = await supabase.from('recipes').update({ archived_at: new Date().toISOString() }).eq('id', r.id);
    if (error) setMsg({ kind: 'err', text: error.message }); else d.reload();
  }
  return (
    <>
      {!creating && <button onClick={() => setCreating(true)}>+ Nouvelle recette</button>}
      {creating && <RecipeForm scope={scope} d={d} onClose={() => setCreating(false)}
        onSaved={() => { setCreating(false); setMsg({ kind: 'ok', text: 'Recette enregistrée.' }); d.reload(); }} onError={t => setMsg({ kind: 'err', text: t })} />}
      {msg && <p className={msg.kind === 'err' ? 'error' : 'ok'} role="status">{msg.text}</p>}
      {d.recipes.length === 0 && !creating && <p className="muted">Aucune recette. Crée la première : les macros se calculent depuis les ingrédients (Ciqual).</p>}
      <ul className="list">
        {d.recipes.map(r => {
          const n = recipeNutrition(r.ings, d.foods, r.servings);
          return (
            <li key={r.id} className="card stack">
              <button type="button" className="rowbtn card" onClick={() => setOpen(open === r.id ? null : r.id)}>
                <strong>{r.title}</strong> <span className="muted small">· {fmt(r.servings, 2)} portions</span><br />
                <MacroLine recipe={r} foods={d.foods} />
              </button>
              {open === r.id && (
                <div className="stack">
                  <ul>{r.ings.map(i => <li key={i.id}>{fmt(i.quantity, 1)} {UNIT_LABEL[i.unit]} {i.label}{i.food_code == null || i.unit !== 'g' ? <span className="muted small"> (non compté dans les macros)</span> : null}</li>)}</ul>
                  {r.instructions && <p style={{ whiteSpace: 'pre-wrap' }}>{r.instructions}</p>}
                  <p className="muted small">Valeurs calculées depuis Ciqual (ANSES) : estimation, pas une prescription médicale.
                    {n.censored.length ? ` Valeurs « < x » comptées à 0 : ${n.censored.join(', ')}.` : ''}
                    {!n.complete ? ` Non comptés : ${[...n.notComputed, ...n.incomplete].join(', ')}.` : ''}</p>
                  <button className="chip" onClick={() => archive(r)}>Retirer cette recette</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function RecipeForm({ scope, d, onClose, onSaved, onError }: { scope: Scope; d: Data; onClose: () => void; onSaved: () => void; onError: (t: string) => void }) {
  const [title, setTitle] = useState('');
  const [servings, setServings] = useState('2');
  const [instr, setInstr] = useState('');
  const [ings, setIngs] = useState<DraftIng[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const sugg = useMemo(() => (q.trim().length >= 2 ? searchFoods(d.foodList, q, 6) : []), [q, d.foodList]);
  let k = ings.length ? Math.max(...ings.map(i => i.key)) + 1 : 1;

  const draft: Recipe = { id: 'draft', title, servings: Number(servings.replace(',', '.')) || 1, instructions: null,
    ings: ings.map(i => ({ id: String(i.key), label: i.label, food_code: i.food_code, quantity: Number(i.qty.replace(',', '.')) || 0, unit: i.unit })) };
  const preview = ings.length ? recipeNutrition(draft.ings.filter(i => i.quantity > 0), d.foods, draft.servings) : null;

  async function save() {
    const s = Number(servings.replace(',', '.'));
    if (!title.trim()) return onError('Donne un nom à la recette.');
    if (!(s > 0)) return onError('Nombre de portions invalide.');
    if (!ings.length) return onError('Ajoute au moins un ingrédient.');
    if (draft.ings.some(i => !(i.quantity > 0))) return onError('Chaque ingrédient doit avoir une quantité > 0.');
    setBusy(true);
    const ins = await supabase.from('recipes').insert({ ...scopeCols(scope), title: title.trim(), servings: s, instructions: instr.trim() || null }).select('id').single();
    if (ins.error) { setBusy(false); return onError(ins.error.message); }
    const r2 = await supabase.from('recipe_ingredients').insert(draft.ings.map(i => ({ recipe_id: ins.data.id, label: i.label, food_code: i.food_code, quantity: i.quantity, unit: i.unit })));
    setBusy(false);
    if (r2.error) { await supabase.from('recipes').delete().eq('id', ins.data.id); return onError(r2.error.message); }
    onSaved();
  }
  return (
    <section className="card stack">
      <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Nom de la recette" aria-label="Nom de la recette" />
      <label className="small muted">Pour combien de portions ? <input inputMode="decimal" value={servings} onChange={e => setServings(e.target.value)} style={{ width: 80 }} /></label>
      <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Ajouter un ingrédient (ex. riz, poulet…)" aria-label="Chercher un ingrédient" />
      <div className="stack sugg">
        {sugg.map(f => (
          <button key={f.code} className="chip" onClick={() => { setIngs([...ings, { key: k++, label: f.fr, food_code: f.code, qty: '100', unit: 'g' }]); setQ(''); }}>{f.fr}</button>
        ))}
        {q.trim().length >= 2 && <button className="chip" onClick={() => { setIngs([...ings, { key: k++, label: q.trim(), food_code: null, qty: '1', unit: 'piece' }]); setQ(''); }}>+ « {q.trim()} » (hors catalogue, sans macros)</button>}
      </div>
      {ings.map(i => (
        <div key={i.key} className="sitem">
          <strong>{i.label}</strong>
          <div className="chips">
            <input inputMode="decimal" style={{ width: 90 }} value={i.qty} aria-label={`Quantité ${i.label}`} onChange={e => setIngs(ings.map(x => x.key === i.key ? { ...x, qty: e.target.value } : x))} />
            <select value={i.unit} aria-label={`Unité ${i.label}`} onChange={e => setIngs(ings.map(x => x.key === i.key ? { ...x, unit: e.target.value as Unit } : x))}>
              <option value="g">g</option><option value="ml">mL</option><option value="piece">pièce(s)</option>
            </select>
            <button className="chip" onClick={() => setIngs(ings.filter(x => x.key !== i.key))}>Retirer</button>
          </div>
        </div>
      ))}
      {preview && (
        <p className="small">Par portion : <strong>{fmt(preview.perServing.kcal, 0)} kcal</strong> · P {fmt(preview.perServing.proteinG)} g · G {fmt(preview.perServing.carbsG)} g · L {fmt(preview.perServing.fatG)} g
          <span className="muted"> (calculé Ciqual{preview.complete ? '' : ' — incomplet : ' + [...preview.notComputed, ...preview.incomplete].join(', ')})</span></p>
      )}
      <textarea value={instr} onChange={e => setInstr(e.target.value)} placeholder="Étapes (facultatif)" rows={4} aria-label="Étapes" />
      <div className="chips"><button onClick={save} disabled={busy}>Enregistrer</button><button className="chip" onClick={onClose}>Annuler</button></div>
    </section>
  );
}
