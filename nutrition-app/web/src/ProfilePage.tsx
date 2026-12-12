import { useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  computeTargets, type Targets, ageFromBirthDate, GOAL_RULES,
  type GoalType, type JobActivity, type Intensity, type SportType, type Sex, type PersonInput,
} from '@tablee/core';
import { supabase } from './supabase';

type PrefKind = 'like' | 'dislike' | 'forbidden' | 'prioritize' | 'limit';
interface Pref { id: string; kind: PrefKind; label: string }

const PREF_LABELS: Record<PrefKind, string> = {
  like: "J'aime", dislike: "Je n'aime pas", forbidden: 'Je ne peux pas manger (allergie, intolérance)',
  prioritize: 'À privilégier', limit: 'À limiter',
};
const JOBS: Record<JobActivity, string> = {
  sedentary: 'Sédentaire (bureau)', light: 'Légère (debout parfois)', moderate: 'Modérée (souvent debout/marche)', heavy: 'Physique (manutention)',
};
const SPORTS: Record<SportType, string> = {
  none: 'Aucun', strength: 'Musculation', running: 'Course', cycling: 'Vélo', swimming: 'Natation',
  team_sport: 'Sport collectif', walking: 'Marche', hiit: 'HIIT / cross-training', other: 'Autre',
};
const INTENSITY: Record<Intensity, string> = { low: 'Faible', moderate: 'Modérée', high: 'Élevée' };

const num = (v: string) => (v === '' ? null : Number(v));

export function ProfilePage({ session }: { session: Session }) {
  const uid = session.user.id;
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [share, setShare] = useState(false);

  const [birth, setBirth] = useState('');
  const [sex, setSex] = useState<Sex>('male');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [targetWeight, setTargetWeight] = useState('');
  const [bodyFat, setBodyFat] = useState('');
  const [job, setJob] = useState<JobActivity>('light');
  const [sessions, setSessions] = useState('0');
  const [sport, setSport] = useState<SportType>('none');
  const [minutes, setMinutes] = useState('0');
  const [intensity, setIntensity] = useState<Intensity>('moderate');
  const [cookMax, setCookMax] = useState('');
  const [goal, setGoal] = useState<GoalType>('maintenance');
  const [activeGoal, setActiveGoal] = useState<GoalType | null>(null);
  const [ov, setOv] = useState({ kcal: '', protein: '', carbs: '', fat: '' });
  const [prefs, setPrefs] = useState<Pref[]>([]);

  useEffect(() => {
    (async () => {
      const [p, np, g, t, pr] = await Promise.all([
        supabase.from('profiles').select('display_name, share_with_household').eq('id', uid).maybeSingle(),
        supabase.from('nutrition_profiles').select('*').eq('user_id', uid).maybeSingle(),
        supabase.from('goals').select('goal_type').eq('user_id', uid).is('ended_on', null).maybeSingle(),
        supabase.from('nutrition_targets').select('*').eq('user_id', uid).maybeSingle(),
        supabase.from('food_preferences').select('id, kind, label').eq('user_id', uid).order('created_at'),
      ]);
      const firstErr = p.error ?? np.error ?? g.error ?? t.error ?? pr.error;
      if (firstErr) setMsg({ kind: 'err', text: `Lecture impossible : ${firstErr.message}. As-tu appliqué les migrations SQL ?` });
      if (p.data) { setDisplayName(p.data.display_name); setShare(p.data.share_with_household); }
      if (np.data) {
        const d = np.data;
        setBirth(d.birth_date); setSex(d.sex_eq); setHeight(String(d.height_cm)); setWeight(String(d.weight_kg));
        setTargetWeight(d.target_weight_kg ?? ''); setBodyFat(d.body_fat_pct ?? ''); setJob(d.job_activity);
        setSessions(String(d.sessions_per_week)); setSport(d.sport_type); setMinutes(String(d.session_minutes));
        setIntensity(d.session_intensity); setCookMax(d.max_cook_minutes ?? '');
      }
      if (g.data) { setGoal(g.data.goal_type); setActiveGoal(g.data.goal_type); }
      if (t.data) setOv({
        kcal: t.data.kcal_override ?? '', protein: t.data.protein_override ?? '',
        carbs: t.data.carbs_override ?? '', fat: t.data.fat_override ?? '',
      });
      setPrefs((pr.data ?? []) as Pref[]);
      setLoading(false);
    })();
  }, [uid]);

  const person: PersonInput | null = useMemo(() => {
    if (!birth || !height || !weight) return null;
    return {
      age: ageFromBirthDate(birth), sex, heightCm: Number(height), weightKg: Number(weight),
      bodyFatPct: bodyFat === '' ? null : Number(bodyFat), job,
      sessionsPerWeek: Number(sessions) || 0, sport, sessionMinutes: Number(minutes) || 0, intensity,
    };
  }, [birth, sex, height, weight, bodyFat, job, sessions, sport, minutes, intensity]);

  const result = useMemo((): { ok: Targets } | { err: string } | null => {
    if (!person) return null;
    try {
      return { ok: computeTargets(person, goal, {
        kcal: num(String(ov.kcal)), proteinG: num(String(ov.protein)),
        carbsG: num(String(ov.carbs)), fatG: num(String(ov.fat)),
      }) };
    } catch (e) { return { err: e instanceof Error ? e.message : String(e) }; }
  }, [person, goal, ov]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!person || !result || 'err' in result) { setMsg({ kind: 'err', text: result && 'err' in result ? result.err : 'Complète le formulaire.' }); return; }
    setMsg(null);
    const steps = [
      supabase.from('profiles').update({ display_name: displayName, share_with_household: share }).eq('id', uid),
      supabase.from('nutrition_profiles').upsert({
        user_id: uid, birth_date: birth, sex_eq: sex, height_cm: Number(height), weight_kg: Number(weight),
        target_weight_kg: num(String(targetWeight)), body_fat_pct: num(String(bodyFat)), job_activity: job,
        sessions_per_week: Number(sessions) || 0, sport_type: sport, session_minutes: Number(minutes) || 0,
        session_intensity: intensity, max_cook_minutes: num(String(cookMax)),
      }),
      supabase.from('nutrition_targets').upsert({
        user_id: uid, computed: result.ok,
        kcal_override: num(String(ov.kcal)), protein_override: num(String(ov.protein)),
        carbs_override: num(String(ov.carbs)), fat_override: num(String(ov.fat)),
      }),
    ];
    for (const s of steps) { const { error } = await s; if (error) { setMsg({ kind: 'err', text: error.message }); return; } }
    if (goal !== activeGoal) {
      const { error } = await supabase.rpc('set_goal', { p_goal: goal });
      if (error) { setMsg({ kind: 'err', text: error.message }); return; }
      setActiveGoal(goal);
    }
    setMsg({ kind: 'ok', text: 'Profil enregistré.' });
  }

  async function addPref(kind: PrefKind, label: string) {
    const clean = label.trim();
    if (!clean) return;
    const { data, error } = await supabase.from('food_preferences').insert({ user_id: uid, kind, label: clean }).select('id, kind, label').single();
    if (error) { setMsg({ kind: 'err', text: error.code === '23505' ? 'Déjà dans la liste.' : error.message }); return; }
    setPrefs(p => [...p, data as Pref]);
  }
  async function delPref(id: string) {
    const { error } = await supabase.from('food_preferences').delete().eq('id', id);
    if (error) setMsg({ kind: 'err', text: error.message }); else setPrefs(p => p.filter(x => x.id !== id));
  }

  if (loading) return <p className="muted">Chargement…</p>;
  const t = result && 'ok' in result ? result.ok : null;

  return (
    <form onSubmit={save} className="stack">
      <h2>Mon profil</h2>

      <section className="card stack">
        <label>Prénom affiché<input value={displayName} onChange={e => setDisplayName(e.target.value)} /></label>
        <div className="grid2">
          <label>Date de naissance<input type="date" required value={birth} onChange={e => setBirth(e.target.value)} /></label>
          <label>Sexe (équations)
            <select value={sex} onChange={e => setSex(e.target.value as Sex)}>
              <option value="male">Homme</option><option value="female">Femme</option>
            </select>
          </label>
          <label>Taille (cm)<input inputMode="decimal" required value={height} onChange={e => setHeight(e.target.value)} /></label>
          <label>Poids (kg)<input inputMode="decimal" required value={weight} onChange={e => setWeight(e.target.value)} /></label>
          <label>Poids objectif (kg)<input inputMode="decimal" value={targetWeight} onChange={e => setTargetWeight(e.target.value)} /></label>
          <label>Masse grasse % (facultatif)<input inputMode="decimal" value={bodyFat} onChange={e => setBodyFat(e.target.value)} /></label>
        </div>
      </section>

      <section className="card stack">
        <h3>Activité</h3>
        <label>Métier / quotidien
          <select value={job} onChange={e => setJob(e.target.value as JobActivity)}>
            {Object.entries(JOBS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <div className="grid2">
          <label>Sport
            <select value={sport} onChange={e => setSport(e.target.value as SportType)}>
              {Object.entries(SPORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>Séances / semaine<input inputMode="numeric" value={sessions} onChange={e => setSessions(e.target.value)} /></label>
          <label>Durée (min)<input inputMode="numeric" value={minutes} onChange={e => setMinutes(e.target.value)} /></label>
          <label>Intensité
            <select value={intensity} onChange={e => setIntensity(e.target.value as Intensity)}>
              {Object.entries(INTENSITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="card stack">
        <h3>Objectif</h3>
        <div className="chips" role="radiogroup" aria-label="Objectif">
          {(Object.keys(GOAL_RULES) as GoalType[]).map(g => (
            <button type="button" key={g} role="radio" aria-checked={goal === g} className={goal === g ? 'chip on' : 'chip'} onClick={() => setGoal(g)}>
              {GOAL_RULES[g].label}
            </button>
          ))}
        </div>
      </section>

      {result && 'err' in result && <p className="error">{result.err}</p>}
      {t && (
        <section className="card stack" aria-live="polite">
          <h3>Mes besoins estimés</h3>
          <div className="kpis">
            <div><b>{t.kcal}</b><span>kcal / jour</span></div>
            <div><b>{t.proteinG} g</b><span>Protéines</span></div>
            <div><b>{t.carbsG} g</b><span>Glucides</span></div>
            <div><b>{t.fatG} g</b><span>Lipides</span></div>
          </div>
          <p className="muted small">
            Métabolisme de base {t.bmr} kcal ({t.bmrMethod === 'katch_mcardle' ? 'Katch-McArdle' : 'Mifflin-St Jeor'}) ·
            dépense estimée {t.tdee} kcal (quotidien {t.neat} + sport {t.exercise}) · ajustement {Math.round(t.goalAdjustmentPct * 100)} %.
            Estimations, pas un avis médical.
          </p>
          {t.warnings.map(w => <p key={w} className="warnbox">{w}</p>)}
          <details>
            <summary>Modifier manuellement</summary>
            <p className="muted small">Laisse vide pour utiliser la valeur calculée.</p>
            <div className="grid2">
              <label>Calories<input inputMode="numeric" value={ov.kcal} onChange={e => setOv({ ...ov, kcal: e.target.value })} /></label>
              <label>Protéines (g)<input inputMode="numeric" value={ov.protein} onChange={e => setOv({ ...ov, protein: e.target.value })} /></label>
              <label>Glucides (g)<input inputMode="numeric" value={ov.carbs} onChange={e => setOv({ ...ov, carbs: e.target.value })} /></label>
              <label>Lipides (g)<input inputMode="numeric" value={ov.fat} onChange={e => setOv({ ...ov, fat: e.target.value })} /></label>
            </div>
          </details>
        </section>
      )}

      <section className="card stack">
        <h3>Préférences alimentaires</h3>
        <label>Temps max pour cuisiner (min)<input inputMode="numeric" value={cookMax} onChange={e => setCookMax(e.target.value)} /></label>
        {(Object.keys(PREF_LABELS) as PrefKind[]).map(k => (
          <PrefBlock key={k} kind={k} title={PREF_LABELS[k]} items={prefs.filter(p => p.kind === k)} onAdd={addPref} onDel={delPref} />
        ))}
      </section>

      <section className="card stack">
        <h3>Partage avec le foyer</h3>
        <label className="row">
          <input type="checkbox" checked={share} onChange={e => setShare(e.target.checked)} />
          <span>Les membres de mon foyer peuvent voir mes objectifs et mes restrictions alimentaires (nécessaire pour adapter les portions et éviter mes allergènes).</span>
        </label>
      </section>

      <button className="primary sticky">Enregistrer</button>
      {msg && <p className={msg.kind === 'err' ? 'error' : 'ok'} role="status">{msg.text}</p>}
    </form>
  );
}

function PrefBlock(props: {
  kind: PrefKind; title: string; items: Pref[];
  onAdd: (k: PrefKind, l: string) => void; onDel: (id: string) => void;
}) {
  const [v, setV] = useState('');
  return (
    <div className="stack">
      <strong>{props.title}</strong>
      <div className="chips">
        {props.items.map(i => (
          <span key={i.id} className={props.kind === 'forbidden' ? 'chip danger' : 'chip'}>
            {i.label}<button type="button" aria-label={`Retirer ${i.label}`} className="x" onClick={() => props.onDel(i.id)}>×</button>
          </span>
        ))}
      </div>
      <div className="row">
        <input value={v} placeholder="Ajouter…" onChange={e => setV(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); props.onAdd(props.kind, v); setV(''); } }} />
        <button type="button" onClick={() => { props.onAdd(props.kind, v); setV(''); }}>Ajouter</button>
      </div>
    </div>
  );
}
