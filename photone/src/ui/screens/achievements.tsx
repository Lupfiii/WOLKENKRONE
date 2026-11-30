// Erfolge: Raster mit Freischaltdatum.
import type { JSX } from 'preact';
import { ACHIEVEMENTS } from '../../core/progression';
import { TopBar } from '../components';
import { Icon } from '../icons';
import { useStore } from '../store';

export function AchievementsScreen(): JSX.Element {
  const st = useStore();
  const got = st.save.profile.achievements;
  const n = ACHIEVEMENTS.filter(a => got[a.id]).length;
  const sorted = [...ACHIEVEMENTS].sort((a, b) => Number(!!got[b.id]) - Number(!!got[a.id]));
  return (
    <>
      <TopBar title="Erfolge" right={<span class="display mono muted" style={{ fontSize: '14px' }}>{n}/{ACHIEVEMENTS.length}</span>} />
      <div class="bar" style={{ marginBottom: '14px' }}><i style={{ width: `${(n / ACHIEVEMENTS.length) * 100}%` }} /></div>
      <div class="ach-grid stagger">
        {sorted.map(a => (
          <div key={a.id} class={`ach${got[a.id] ? ' on' : ''}`}>
            <div class="ai"><Icon name={got[a.id] ? a.icon : 'lock'} /></div>
            <b>{a.title}</b>
            <small>{a.desc}</small>
            {got[a.id] ? <small class="dim">{new Date(got[a.id]).toLocaleDateString('de-DE')}</small> : null}
          </div>
        ))}
      </div>
      <div style={{ height: '16px' }} />
    </>
  );
}
