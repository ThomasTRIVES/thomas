// Thème clair / sombre de l'interface (préférence stockée sur l'appareil).
import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';
const KEY = 'rds-theme';
const subs = new Set<() => void>();

function initial(): Theme {
  try { const v = localStorage.getItem(KEY); if (v === 'light' || v === 'dark') return v; } catch { /* stockage indisponible */ }
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
let current: Theme = initial();

function apply(t: Theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = t;
  document.documentElement.style.colorScheme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#141413' : '#f4f1ea');
}
apply(current);

export function getTheme() { return current; }
export function setTheme(t: Theme) {
  current = t; apply(t);
  try { localStorage.setItem(KEY, t); } catch { /* ignore */ }
  subs.forEach((f) => f());
}
export function toggleTheme() { setTheme(current === 'dark' ? 'light' : 'dark'); }
export function useTheme(): Theme {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => current);
}

// Couleurs du plan 2D (SVG) selon le thème.
export const PLAN_COLORS = {
  light: { paper: '#f3efe7', grid: '#d9d3c6', gridMaj: '#c4bba9', hatch: '#9a9384', ghostFill: '#e8e2d6', ghostStroke: '#9e968a', ghostText: '#6f685c', floor: '#f7f3ec', wall: '#2f2f33', ink: '#1c1c1e', item: '#6b6b70', itemFill: 'rgba(255,255,255,.78)', itemText: '#3a3a3e', op: '#3a3a3e', gap: '#fbfaf7', halo: '#fbfaf7', letter: '#8a8578', angle: '#5b5b60', est: '#c46a00' },
  dark: { paper: '#1b1a18', grid: '#2c2a27', gridMaj: '#3b3833', hatch: '#6c665c', ghostFill: '#2a2825', ghostStroke: '#5c574e', ghostText: '#9b9487', floor: '#24221f', wall: '#d8d2c6', ink: '#ece7dd', item: '#a7a39b', itemFill: 'rgba(60,57,52,.85)', itemText: '#e2ddd3', op: '#cfc9bd', gap: '#24221f', halo: '#1b1a18', letter: '#a39c8e', angle: '#b5afa4', est: '#f0a04b' },
};
