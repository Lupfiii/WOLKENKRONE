// Globale Benachrichtigungen der Regie: unabhängig von Scrollposition und geöffneter Ansicht, mit Prioritäten,
// Deduplizierung, Gruppierung, Aktionen direkt in der Meldung und einer Historie.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { GameState } from '../../packages/contracts/index.js';
import type { HostRuntime } from '../../packages/net/host.js';
import { serverNow } from '../../packages/net/clock.js';
import type { Players, PresenceMap } from '../../packages/net/room.js';
import { Button, Icon, cx, useUi, type IconName, type Style } from '../../packages/ui/index.js';
import { activeKeys, deriveNotices, levelRank, type NoticeAction, type NoticeEvent, type NoticeLevel, type Snapshot } from './notices.js';
import type { useAct } from './useHost.js';

interface Notice extends NoticeEvent { id: number; at: number; count: number; dismissed: boolean; resolved: boolean }
type Msg = { type: 'add'; events: NoticeEvent[]; at: number } | { type: 'sync'; active: Set<string> } | { type: 'dismiss'; id: number } | { type: 'expire'; now: number } | { type: 'clear' };

const HISTORY = 80;
const LIFETIME: Record<NoticeLevel, number> = { info: 6000, success: 8000, warning: 12000, action: Infinity, critical: Infinity };
const ICON: Record<NoticeLevel, IconName> = { info: 'info', success: 'check', warning: 'bolt', action: 'quest', critical: 'skull' };
const LEVEL_LABEL: Record<NoticeLevel, string> = { info: 'Info', success: 'Erfolg', warning: 'Warnung', action: 'Aktion erforderlich', critical: 'Kritisch' };
let nextId = 1;

function reducer(list: Notice[], msg: Msg): Notice[] {
  switch (msg.type) {
    case 'add': {
      let result = list;
      for (const event of msg.events) {
        if (result.some(item => item.key === event.key)) continue; // Deduplizierung über den Ereignisschlüssel
        const group = event.group ? result.find(item => item.group === event.group && !item.dismissed && msg.at - item.at < 20000) : undefined;
        if (group) {
          result = result.map(item => item === group ? { ...item, teamId: undefined, count: item.count + 1, at: msg.at, title: 'Spieler beigetreten', body: `${item.body}\n${event.body ?? ''}`, key: item.key } : item);
          result = [...result, { ...event, id: nextId++, at: msg.at, count: 1, dismissed: true, resolved: false }]; // nur Historie
          continue;
        }
        result = [...result, { ...event, id: nextId++, at: msg.at, count: 1, dismissed: false, resolved: false }];
      }
      return result.slice(-HISTORY);
    }
    case 'sync': return list.some(item => item.persistent && !item.resolved && !msg.active.has(item.key))
      ? list.map(item => item.persistent && !item.resolved && !msg.active.has(item.key) ? { ...item, resolved: true, dismissed: true } : item) : list;
    case 'dismiss': return list.map(item => item.id === msg.id ? { ...item, dismissed: true } : item);
    case 'expire': return list.some(item => !item.dismissed && !item.persistent && msg.now - item.at > LIFETIME[item.level])
      ? list.map(item => !item.dismissed && !item.persistent && msg.now - item.at > LIFETIME[item.level] ? { ...item, dismissed: true } : item) : list;
    case 'clear': return list.map(item => item.persistent && !item.resolved ? item : { ...item, dismissed: true });
  }
}

export function NoticeCenter({ state, runtime, players, presence, answered, act, busy }: {
  state: GameState; runtime: HostRuntime; players: Players; presence: PresenceMap; answered: number;
  act: ReturnType<typeof useAct>['act']; busy: boolean;
}) {
  const { confirm } = useUi();
  const [list, send] = useReducer(reducer, []);
  const [open, setOpen] = useState(false);
  const [seenUntil, setSeenUntil] = useState(0);
  const previous = useRef<Snapshot | null>(null);

  useEffect(() => {
    const snapshot: Snapshot = { state, players, presence, answered, now: serverNow() };
    const events = deriveNotices(previous.current, snapshot);
    previous.current = snapshot;
    if (events.length) send({ type: 'add', events, at: Date.now() });
    send({ type: 'sync', active: activeKeys(snapshot) });
  }, [state, players, presence, answered]);

  useEffect(() => { const timer = setInterval(() => send({ type: 'expire', now: Date.now() }), 1000); return () => clearInterval(timer); }, []);

  const visible = useMemo(() => list.filter(item => !item.dismissed)
    .sort((a, b) => levelRank[b.level] - levelRank[a.level] || b.at - a.at), [list]);
  const unread = list.filter(item => item.at > seenUntil).length;
  const shown = visible.slice(0, 4);

  const run = async (notice: Notice, action: NoticeAction) => {
    if (action.kind === 'dispatch' && action.confirm && !await confirm({ title: action.confirm, body: notice.body ?? '', confirm: action.label })) return;
    const ok = await act(() => action.kind === 'run' ? runtime.run(action.type) : runtime.dispatch(action.command));
    if (ok) send({ type: 'dismiss', id: notice.id });
  };
  const teamColor = (notice: Notice) => state.project.teams.find(team => team.id === notice.teamId)?.color;

  return <>
    <button type="button" className={cx('notice-bell', unread > 0 && 'has-unread')} aria-label={`Benachrichtigungen (${unread} neu)`} aria-expanded={open}
      onClick={() => { setOpen(!open); setSeenUntil(Date.now()); }} data-testid="notice-bell">
      <Icon name="mail" size={20} />{unread > 0 && <b className="wk-num">{unread > 99 ? '99+' : unread}</b>}
    </button>
    <section className="notice-stack" aria-live="polite" aria-label="Benachrichtigungen">
      {shown.map(notice => <article key={notice.id} className={cx('notice', `notice--${notice.level}`)} style={teamColor(notice) ? { '--team': teamColor(notice) } as Style : undefined}
        data-testid={`notice-${notice.level}`}>
        <header>
          <Icon name={ICON[notice.level]} size={18} />
          <span className="notice__level">{LEVEL_LABEL[notice.level]}</span>
          {notice.count > 1 && <span className="notice__count wk-num">×{notice.count}</span>}
          {!(notice.persistent && !notice.resolved) && <button type="button" className="notice__close" aria-label="Meldung schließen" onClick={() => send({ type: 'dismiss', id: notice.id })}><Icon name="cross" size={14} /></button>}
        </header>
        <h3>{notice.title}</h3>
        {notice.body && <p>{notice.body}</p>}
        {notice.actions && notice.actions.length > 0 && <div className="notice__actions">
          {notice.actions.map(action => <Button key={action.label} size="s" variant={action.primary ? 'ember' : 'ghost'} disabled={busy}
            onClick={() => void run(notice, action)} data-testid="notice-action">{action.label}</Button>)}
        </div>}
      </article>)}
      {visible.length > shown.length && <button type="button" className="notice-more" onClick={() => setOpen(true)}>+{visible.length - shown.length} weitere Meldungen</button>}
    </section>
    {open && <aside className="notice-history" aria-label="Benachrichtigungsverlauf">
      <header><b>Verlauf</b><span className="wk-muted">{list.length} Meldungen</span>
        <Button size="s" variant="ghost" onClick={() => send({ type: 'clear' })}>Alle ausblenden</Button>
        <button type="button" className="notice__close" aria-label="Verlauf schließen" onClick={() => setOpen(false)}><Icon name="cross" size={14} /></button></header>
      <ol>{[...list].reverse().map(notice => <li key={notice.id} className={cx(`notice--${notice.level}`, notice.resolved && 'is-resolved')}>
        <time className="wk-num">{new Date(notice.at).toLocaleTimeString('de-DE')}</time>
        <b>{notice.title}</b>{notice.body && <span>{notice.body.split('\n')[0]}</span>}
        {notice.resolved && <em>erledigt</em>}
      </li>)}</ol>
    </aside>}
  </>;
}
