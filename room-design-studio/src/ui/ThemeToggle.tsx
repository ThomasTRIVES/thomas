import { Icon } from './common';
import { toggleTheme, useTheme } from './theme';

// Bascule clair / sombre : la lune passe en mode nuit, le soleil revient en clair.
export function ThemeToggle({ label = false }: { label?: boolean }) {
  const dark = useTheme() === 'dark';
  const t = dark ? 'Passer en mode clair' : 'Passer en mode sombre';
  return <button className={'btn themebtn' + (label ? '' : ' icon')} onClick={toggleTheme} title={t} aria-label={t} aria-pressed={dark} data-testid="theme-toggle">
    <Icon n={dark ? 'sun' : 'moon'} />{label && (dark ? 'Mode clair' : 'Mode sombre')}
  </button>;
}
