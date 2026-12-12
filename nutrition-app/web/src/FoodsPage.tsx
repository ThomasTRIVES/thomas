import { useEffect, useMemo, useState } from 'react';
import { loadCiqual, searchFoods, computeNutrition, hasCompleteMacros, type Food, type CiqualFile } from '@tablee/core';

interface Line { food: Food; grams: string }

let cache: Promise<{ foods: Food[]; meta: CiqualFile }> | null = null;
function loadCatalogue() {
  cache ??= fetch('/data/ciqual.json').then(r => {
    if (!r.ok) throw new Error('Catalogue indisponible');
    return r.json() as Promise<CiqualFile>;
  }).then(meta => ({ foods: loadCiqual(meta), meta }));
  return cache;
}

const fmt = (v: number | null, d = 1) => (v == null ? '—' : String(Math.round(v * 10 ** d) / 10 ** d).replace('.', ','));

export function FoodsPage() {
  const [data, setData] = useState<{ foods: Food[]; meta: CiqualFile } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [plate, setPlate] = useState<Line[]>([]);
  const [servings, setServings] = useState('1');
  const [plateOpen, setPlateOpen] = useState(false);
  const [justAdded, setJustAdded] = useState<number | null>(null);

  useEffect(() => { loadCatalogue().then(setData).catch(e => { cache = null; setErr(String(e.message ?? e)); }); }, []);
  const results = useMemo(() => (data ? searchFoods(data.foods, q, 25) : []), [data, q]);

  const nutrition = useMemo(() => {
    const lines = plate.map(l => ({ food: l.food, grams: Math.max(0, Number(l.grams.replace(',', '.')) || 0) }));
    try { return lines.length ? computeNutrition(lines, Math.max(1, Number(servings) || 1)) : null; } catch { return null; }
  }, [plate, servings]);

  if (err) return <p className="error">{err}. Ce catalogue est disponible hors ligne après un premier chargement.</p>;
  if (!data) return <p className="muted">Chargement du catalogue…</p>;

  return (
    <div className="stack">
      <h2>Aliments</h2>
      <input type="search" value={q} placeholder="Chercher : poulet, riz cuit, fromage blanc…" onChange={e => setQ(e.target.value)} aria-label="Rechercher un aliment" />


      {q.trim() && results.length === 0 && <p className="muted">Aucun aliment trouvé.</p>}
      <ul className="list">
        {results.map(f => (
          <li key={f.code} className="card food">
            <div>
              <strong>{f.fr}</strong>
              <div className="muted small">{f.group}</div>
              {hasCompleteMacros(f)
                ? <div className="small">pour 100 g : <b>{fmt(f.kcal, 0)} kcal</b> · P {fmt(f.protein)} g · G {fmt(f.carbs)} g · L {fmt(f.fat)} g</div>
                : <div className="small warnbox">Valeurs nutritionnelles incomplètes dans la source : non utilisable pour les calculs.</div>}
            </div>
            <button type="button" disabled={!hasCompleteMacros(f)} className={justAdded === f.code ? 'primary' : ''}
              onClick={() => { setPlate(p => [...p, { food: f, grams: '100' }]); setJustAdded(f.code); setTimeout(() => setJustAdded(c => (c === f.code ? null : c)), 1200); }}>
              {justAdded === f.code ? 'Ajouté ✓' : '+ Assiette'}
            </button>
          </li>
        ))}
      </ul>

      {plate.length > 0 && !plateOpen && (
        <button type="button" className="cart" onClick={() => setPlateOpen(true)} aria-label={`Ouvrir l'assiette, ${plate.length} aliment${plate.length > 1 ? 's' : ''}`}>
          <span className="cart-badge">{plate.length}</span>
          <span className="cart-text"><strong>Mon assiette</strong>
            <small>{nutrition ? `${nutrition.perServing.kcal} kcal · P ${fmt(nutrition.perServing.proteinG)} g · G ${fmt(nutrition.perServing.carbsG)} g · L ${fmt(nutrition.perServing.fatG)} g` : ''}</small></span>
          <span className="cart-open">Ouvrir ▲</span>
        </button>
      )}
      {plateOpen && (
        <div className="sheet-backdrop" onClick={() => setPlateOpen(false)}>
          <section className="sheet stack" role="dialog" aria-modal="true" aria-label="Mon assiette" onClick={e => e.stopPropagation()}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h3>Mon assiette ({plate.length})</h3>
              <button type="button" onClick={() => setPlateOpen(false)}>Fermer</button>
            </div>
            {plate.length === 0 && <p className="muted">L'assiette est vide. Ajoute des aliments avec « + Assiette ».</p>}
          {plate.map((l, i) => (
            <div key={i} className="row">
              <span style={{ flex: 1 }}>{l.food.fr}</span>
              <input style={{ width: 84 }} inputMode="decimal" aria-label={`Grammes de ${l.food.fr}`} value={l.grams}
                onChange={e => setPlate(p => p.map((x, j) => (j === i ? { ...x, grams: e.target.value } : x)))} />
              <span className="muted">g</span>
              <button type="button" aria-label={`Retirer ${l.food.fr}`} onClick={() => setPlate(p => p.filter((_, j) => j !== i))}>×</button>
            </div>
          ))}
          <label>Nombre de portions<input inputMode="numeric" value={servings} onChange={e => setServings(e.target.value)} /></label>
          {nutrition && (
            <>
              <div className="kpis">
                <div><b>{nutrition.perServing.kcal}</b><span>kcal / portion</span></div>
                <div><b>{fmt(nutrition.perServing.proteinG)} g</b><span>Protéines</span></div>
                <div><b>{fmt(nutrition.perServing.carbsG)} g</b><span>Glucides</span></div>
                <div><b>{fmt(nutrition.perServing.fatG)} g</b><span>Lipides</span></div>
              </div>
              <p className="muted small">Fibres {fmt(nutrition.perServing.fiberG)} g · Sucres {fmt(nutrition.perServing.sugarsG)} g · Sel {fmt(nutrition.perServing.saltG)} g par portion.
                Origine : <b>calculé par Tablée</b> à partir de la table Ciqual (valeurs pour 100 g multipliées par la quantité).</p>
              {nutrition.censored.length > 0 && <p className="muted small">Certaines valeurs sources sont « inférieures à un seuil » (comptées 0) : {nutrition.censored.join(', ')}.</p>}
            </>
          )}
          <button type="button" onClick={() => setPlate([])}>Vider l'assiette</button>
          </section>
        </div>
      )}
      <p className="muted small">
        Source : {data.meta.source} {data.meta.licence}, version {data.meta.version} —{' '}
        <a href={data.meta.url} target="_blank" rel="noreferrer">ciqual.anses.fr</a>. Valeurs pour 100 g de partie comestible.
        « — » = valeur non disponible (jamais remplacée par 0).
      </p>
    </div>
  );
}
