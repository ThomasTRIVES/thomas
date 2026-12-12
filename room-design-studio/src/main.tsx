import { useMeasures } from './store/measures';
import { useInspo } from './store/inspirations';
import { Box3, Vector3 } from 'three';
import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';
import { useStore } from './store/store';
import { viewApi } from './three/viewApi';
import { useLibrary } from './store/library';
(window as any).__rds = { store: useStore, viewApi, lib: useLibrary, inspo: useInspo, measures: useMeasures, THREE: { Box3, Vector3 } }; // outil de test/débogage
createRoot(document.getElementById('root')!).render(<App />);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
      const urls = performance.getEntriesByType('resource').map((r) => r.name).concat(location.href);
      reg.active?.postMessage({ type: 'precache', urls });
    }).catch(() => {});
  });
}
// demande un stockage durable pour que le navigateur ne purge pas les projets/photos
void navigator.storage?.persist?.();
