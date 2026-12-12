import { useEffect, useState } from 'react';
import { useStore } from './store/store';
import { Dashboard } from './ui/Dashboard';
import { Editor } from './ui/Editor';
import { Toast } from './ui/common';

export function App() {
  const project = useStore((s) => s.project); const open = useStore((s) => s.open); const close = useStore((s) => s.close);
  const [msg, setMsg] = useState<string | null>(null); const [start, setStart] = useState<'draw' | 'import' | 'photos' | 'plan' | undefined>();
  const toast = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2600); };
  useEffect(() => { const t = (e: Event) => toast(String((e as CustomEvent).detail)); window.addEventListener('rds-toast', t); return () => window.removeEventListener('rds-toast', t); }, []);
  useEffect(() => { const b = (e: BeforeUnloadEvent) => { if (useStore.getState().saveState === 'dirty') { void useStore.getState().flush(); e.preventDefault(); } }; window.addEventListener('beforeunload', b); return () => window.removeEventListener('beforeunload', b); }, []);
  return <>
    {project ? <Editor key={project.id} onExit={close} toast={toast} start={start} /> : <Dashboard onOpen={(p, s) => { const st = /^start:(draw|import|photos)$/.exec(p.notes ?? '')?.[1] as any; setStart(s ?? st); open(st ? { ...p, notes: '' } : p); }} />}
    <Toast msg={msg} />
  </>;
}
