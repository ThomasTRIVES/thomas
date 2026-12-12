import { useEffect, useState } from 'react';
import { useMeasures } from '../../store/measures';
import { Icon } from '../common';
import { CalcTool, ConverterTool } from './CalcTools';
import { CameraTool } from './CameraTool';
import { NotebookTool } from './Notebook';
import { OpeningsTool, PlanTool, type OpenFn } from './RoomTools';
import { InclinoTool, LevelTool, ProtractorTool } from './SensorTools';
import { ToolHead } from './shared';

const TOOLS = [
  { id: 'camera', icon: 'camera', t: 'Mètre virtuel', d: 'Caméra : réalité augmentée si l’appareil la gère, sinon photo calibrée avec un objet de référence.' },
  { id: 'level', icon: 'grid', t: 'Niveau à bulle', d: 'Horizontalité d’une étagère, d’un sol, d’un cadre. Calibrable.' },
  { id: 'incline', icon: 'rotate', t: 'Inclinomètre', d: 'Pentes de plafond, escaliers, surfaces obliques, aplomb d’un mur.' },
  { id: 'protractor', icon: 'compare', t: 'Rapporteur d’angle', d: 'Angle entre deux surfaces, entre deux murs, ou sur une photo.' },
  { id: 'calc', icon: 'box', t: 'Surfaces et volumes', d: 'Sol, murs, plafond, volume ; peinture, papier peint, revêtement.' },
  { id: 'openings', icon: 'door', t: 'Portes et fenêtres', d: 'Fiche par ouverture : cotes, appui, tableau, sens, photo.' },
  { id: 'plan', icon: 'top', t: 'Plan de mesure 2D', d: 'Contour mur par mur avec longueurs et angles, pièces irrégulières.' },
  { id: 'notebook', icon: 'list', t: 'Carnet de mesures', d: 'Toutes les mesures par projet, bâtiment, étage, pièce. Export CSV.' },
  { id: 'convert', icon: 'ruler', t: 'Convertisseur', d: 'mm, cm, m, pouces, pieds, m², m³, degrés et pentes en %.' },
] as const;
type ToolId = (typeof TOOLS)[number]['id'];

export function MeasureView({ onOpenProject }: { onOpenProject: OpenFn }) {
  const { loaded, load, measures, plans } = useMeasures(); const [tool, setTool] = useState<ToolId | null>(null);
  useEffect(() => { if (!loaded) void load(); }, [loaded, load]);
  useEffect(() => { window.scrollTo?.(0, 0); document.querySelector('.main')?.scrollTo?.(0, 0); }, [tool]);
  const cur = TOOLS.find((t) => t.id === tool);
  if (cur) return <div className="mview" data-testid={'tool-' + cur.id}>
    <ToolHead title={cur.t} onBack={() => setTool(null)} />
    {cur.id === 'camera' && <CameraTool />}
    {cur.id === 'level' && <LevelTool />}
    {cur.id === 'incline' && <InclinoTool />}
    {cur.id === 'protractor' && <ProtractorTool />}
    {cur.id === 'calc' && <CalcTool />}
    {cur.id === 'openings' && <OpeningsTool />}
    {cur.id === 'plan' && <PlanTool onOpenProject={onOpenProject} />}
    {cur.id === 'notebook' && <NotebookTool onOpenProject={onOpenProject} onTool={(t) => setTool(t as ToolId)} />}
    {cur.id === 'convert' && <ConverterTool />}
  </div>;
  return <div className="mview">
    <div className="mtools" data-testid="mtools">{TOOLS.map((t) => <button key={t.id} className="mtool" data-testid={'mt-' + t.id} onClick={() => setTool(t.id)}>
      <Icon n={t.icon} /><b>{t.t}</b><span>{t.d}</span>
      {t.id === 'notebook' && measures.length > 0 && <span className="badge ok">{measures.length} mesure{measures.length > 1 ? 's' : ''}</span>}
      {t.id === 'plan' && plans.length > 0 && <span className="badge ok">{plans.length} plan{plans.length > 1 ? 's' : ''}</span>}
    </button>)}</div>
    <div className="note small" style={{ marginTop: 14 }}><b>Ce que mesure vraiment un téléphone depuis le web :</b> le niveau, l’inclinomètre et le rapporteur utilisent l’accéléromètre (fiable au demi-degré, mieux après calibration). Le mètre virtuel utilise la réalité augmentée WebXR quand le navigateur la propose (Android/Chrome) ; Safari sur iPhone ne la propose pas et ne donne pas accès au LiDAR : on passe alors par une photo étalonnée. Chaque valeur garde sa méthode et son niveau de précision : <span className="badge ok">Mesuré</span> <span className="badge man">Capteur</span> <span className="badge man">Photo calibrée</span> <span className="badge est">Estimé</span>.</div>
  </div>;
}
