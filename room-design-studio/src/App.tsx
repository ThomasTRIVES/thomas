import { useEffect, useState } from 'react';
import { useStore } from './store/store';
import { Dashboard } from './ui/Dashboard';
import { Editor } from './ui/Editor';
import { Toast } from './ui/common';

export function App() {
  const project = useStore((s) => s.project); const open = useStore((s) => s.open); const close = useStore((s) => s.close);
  const [msg, setMsg] = useState<string | null>(null); const [start, setStart] = useState<'draw' | 'import' | 'photos' | undefined>();
  const toast = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2600); };
  useEffect(() => { const b = (e: BeforeUnloadEvent) => { if (useStore.getState().saveState === 'dirty') { void useStore.getState().flush(); e.preventDefault(); } }; window.addEventListener('beforeunload', b); return () => window.removeEventListener('beforeunload', b); }, []);
  return <>
    {project ? <Editor key={project.id} onExit={close} toast={toast} start={start} /> : <Dashboard onOpen={(p) => { const st = /^start:(draw|import|photos)$/.exec(p.notes ?? '')?.[1] as any; setStart(st); open(st ? { ...p, notes: '' } : p); }} />}
    <Toast msg={msg} />
  </>;
}
