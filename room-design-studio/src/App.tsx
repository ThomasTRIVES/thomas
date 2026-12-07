import { useEffect, useState } from 'react';
import { useStore } from './store/store';
import { Dashboard } from './ui/Dashboard';
import { Editor } from './ui/Editor';
import { Toast } from './ui/common';

export function App() {
  const project = useStore((s) => s.project); const open = useStore((s) => s.open); const close = useStore((s) => s.close);
  const [msg, setMsg] = useState<string | null>(null); const [photosFirst, setPF] = useState(false);
  const toast = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2600); };
  useEffect(() => { const b = (e: BeforeUnloadEvent) => { if (useStore.getState().saveState === 'dirty') { void useStore.getState().flush(); e.preventDefault(); } }; window.addEventListener('beforeunload', b); return () => window.removeEventListener('beforeunload', b); }, []);
  return <>
    {project ? <Editor key={project.id} onExit={close} toast={toast} startTab={photosFirst ? 'photos' : undefined} /> : <Dashboard onOpen={(p) => { setPF(p.notes === 'start:photos'); open(p.notes === 'start:photos' ? { ...p, notes: '' } : p); }} />}
    <Toast msg={msg} />
  </>;
}
