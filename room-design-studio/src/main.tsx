import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';
import { useStore } from './store/store';
import { viewApi } from './three/viewApi';
(window as any).__rds = { store: useStore, viewApi }; // outil de test/débogage
createRoot(document.getElementById('root')!).render(<App />);
