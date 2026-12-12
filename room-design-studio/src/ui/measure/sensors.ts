// Capteurs de mouvement du téléphone (accéléromètre → gravité, gyroscope → cap relatif).
// Aucune valeur n'est simulée : sans capteur, l'état passe à « unavailable » et l'interface l'explique.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { G3 } from '../../model/measure';

export type SensorStatus = 'idle' | 'asking' | 'on' | 'denied' | 'unavailable' | 'insecure';
interface Reading { g: G3 | null; alpha: number | null }

const needsPermission = () => typeof (window as any).DeviceMotionEvent?.requestPermission === 'function';
export const sensorApiPresent = () => typeof window !== 'undefined' && ('DeviceMotionEvent' in window || 'DeviceOrientationEvent' in window);

/** `start()` doit être appelé depuis un geste (clic) : iOS l'exige pour demander l'autorisation. */
export function useMotion() {
  const [status, setStatus] = useState<SensorStatus>('idle');
  const [r, setR] = useState<Reading>({ g: null, alpha: null });
  const got = useRef(false), raf = useRef(0), last = useRef<Reading>({ g: null, alpha: null });
  const onMotion = useCallback((e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity; if (!a || a.x == null || a.y == null || a.z == null) return;
    got.current = true; last.current = { ...last.current, g: { x: a.x, y: a.y, z: a.z } };
    if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; setR(last.current); });
  }, []);
  const onOrient = useCallback((e: DeviceOrientationEvent) => { if (e.alpha != null) last.current = { ...last.current, alpha: e.alpha }; }, []);
  const stop = useCallback(() => { window.removeEventListener('devicemotion', onMotion); window.removeEventListener('deviceorientation', onOrient); }, [onMotion, onOrient]);
  useEffect(() => stop, [stop]);
  const start = useCallback(async () => {
    if (!window.isSecureContext) { setStatus('insecure'); return; }
    if (!sensorApiPresent()) { setStatus('unavailable'); return; }
    setStatus('asking');
    // iOS (et certains Chrome récents) : autorisation explicite. Un refus n'est retenu que si aucune donnée n'arrive ensuite.
    let refused = false;
    if (needsPermission()) {
      try {
        const p = await (window as any).DeviceMotionEvent.requestPermission();
        if (typeof (window as any).DeviceOrientationEvent?.requestPermission === 'function') await (window as any).DeviceOrientationEvent.requestPermission().catch(() => 'denied');
        refused = p !== 'granted';
      } catch { refused = true; }
    }
    got.current = false;
    window.addEventListener('devicemotion', onMotion); window.addEventListener('deviceorientation', onOrient);
    // un ordinateur expose l'API mais n'envoie jamais de données : on le détecte au lieu d'afficher 0°
    setTimeout(() => { if (got.current) setStatus('on'); else { stop(); setStatus(refused ? 'denied' : 'unavailable'); } }, 1500);
  }, [onMotion, onOrient, stop]);
  useEffect(() => { if (status === 'asking' && r.g) setStatus('on'); }, [r.g, status]);
  return { status, g: r.g, alpha: r.alpha, start, stop };
}

export const STATUS_TEXT: Record<Exclude<SensorStatus, 'on' | 'idle' | 'asking'>, string> = {
  denied: 'Accès aux capteurs de mouvement refusé. Sur iPhone : recharge la page et accepte la demande « Mouvement et orientation » (ou Réglages › Safari › Mouvement et orientation).',
  unavailable: 'Aucun capteur de mouvement ne répond sur cet appareil (ordinateur, ou navigateur qui ne les expose pas). Ouvre cet outil sur ton téléphone. Aucune valeur n’est affichée plutôt que d’en inventer.',
  insecure: 'Les capteurs ne sont accessibles que sur une page sécurisée (https).',
};
/** Décalage de calibration mémorisé par outil. */
export function useCalib<T>(key: string, init: T) {
  const k = 'rds.calib.' + key;
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : init; } catch { return init; } });
  const save = (x: T) => { setV(x); localStorage.setItem(k, JSON.stringify(x)); };
  return [v, save] as const;
}
/** Moyenne glissante exponentielle d'une valeur numérique (affichage stable). */
export function useSmooth(v: number | null, k = 0.25) {
  const ref = useRef<number | null>(null);
  if (v == null) { ref.current = null; return null; }
  ref.current = ref.current == null ? v : ref.current + (v - ref.current) * k;
  return ref.current;
}
