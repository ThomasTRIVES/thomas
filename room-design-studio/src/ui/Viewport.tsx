import { useEffect, useRef } from 'react';
import { Engine } from '../three/engine';
import { viewApi } from '../three/viewApi';
import type { Room } from '../model/types';
import { useStore } from '../store/store';
import { useTheme } from '../ui/theme';
import { LIB_MIME, placeLibObject } from './library/util';
import { useLibrary } from '../store/library';

export function Viewport({ room, main = true, snap = 1 }: { room: Room; main?: boolean; snap?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const eng = useRef<Engine | null>(null);
  const selection = useStore((s) => s.selection), view = useStore((s) => s.view);
  const theme = useTheme();
  const roomRef = useRef(room); roomRef.current = room;

  useEffect(() => {
    const st = useStore.getState;
    const e = new Engine(ref.current!, main ? {
      onSelect: (id) => st().select(id),
      onDragStart: () => st().beginDrag(),
      onDrag: (id, patch) => st().update('Déplacement', (p) => {
        const r = p.rooms.find((x) => x.id === p.activeRoomId)!; const it = r.items.find((i) => i.id === id); if (!it) return;
        if (patch.mount) it.mount = patch.mount; else { if (patch.x !== undefined) it.x = patch.x; if (patch.z !== undefined) it.z = patch.z; }
      }, { history: false }),
      onDragEnd: () => st().endDrag('Déplacement'),
    } : {}, main);
    eng.current = e; if (main) viewApi.engine = e;
    e.setRoom(roomRef.current, main ? st().selection : null);
    return () => { if (main && viewApi.engine === e) viewApi.engine = null; e.dispose(); eng.current = null; };
    // eslint-disable-next-line
  }, []);
  useEffect(() => { eng.current?.setRoom(room, main ? selection : null); }, [room]); // eslint-disable-line
  useEffect(() => { if (main) eng.current?.setSelection(selection); }, [selection, main]);
  useEffect(() => { if (main) eng.current?.setView(view); }, [view, main]);
  useEffect(() => { if (eng.current) eng.current.snap = snap; }, [snap]);
  useEffect(() => { eng.current?.setDark(theme === 'dark'); }, [theme]);
  return <div className="cv" ref={ref}
    onDragOver={(e) => { if (main && e.dataTransfer.types.includes(LIB_MIME)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }}
    onDrop={(e) => {
      const lid = e.dataTransfer.getData(LIB_MIME); if (!lid || !eng.current) return; e.preventDefault();
      const o = useLibrary.getState().objects.find((x) => x.id === lid); if (!o) return;
      const t = eng.current.dropTarget(e.clientX, e.clientY);
      if (o.mount === 'wall' && t.wall) placeLibObject(lid, { wall: t.wall.wall, u: t.wall.u, v: t.wall.v });
      else if (o.mount !== 'wall' && t.floor) placeLibObject(lid, { x: Math.round(t.floor.x), z: Math.round(t.floor.z) });
      else placeLibObject(lid);
    }} />;
}
