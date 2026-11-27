import { useCallback, useEffect, useRef, useState } from 'react';
import { limitToLast, onValue, query, ref } from 'firebase/database';
import { logEntrySchema, type GameState, type LogEntry } from '../../packages/contracts/index.js';
import { HostRuntime, type DispatchResult } from '../../packages/net/host.js';
import { explainError, firebase } from '../../packages/net/firebase.js';
import { paths } from '../../packages/net/paths.js';
import { useUi } from '../../packages/ui/index.js';

/** Hält die Host-Runtime eines Raums (Engine im Browser der Spielleitung) und ihren Zustand. */
export function useHost(code: string, uid: string) {
  const [runtime] = useState(() => new HostRuntime(code, uid));
  const [state, setState] = useState<GameState>();
  const [error, setError] = useState('');
  const { toast } = useUi();
  useEffect(() => {
    let alive = true;
    runtime.start().catch(reason => { if (alive) setError(explainError(reason)); });
    const offState = runtime.onState(value => { if (alive) setState(value); });
    const offNotice = runtime.onNotice(message => toast(message, 'info'));
    return () => { alive = false; offState(); offNotice(); runtime.stop(); };
  }, [runtime, toast]);
  return { runtime, state, error };
}

/** Führt Regie-Aktionen aus: sperrt während der Ausführung (Schutz vor Doppelklicks) und meldet Fehler. */
export function useAct() {
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const act = useCallback(async (task: () => Promise<DispatchResult | void>, success?: string) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    try {
      const result = await task();
      if (result && !result.ok) { toast(result.error ?? 'Aktion abgelehnt.', 'error'); return false; }
      if (success) toast(success, 'ok');
      return true;
    } catch (error) {
      toast(explainError(error), 'error');
      return false;
    } finally { running.current = false; setBusy(false); }
  }, [toast]);
  return { act, busy };
}

export function useLog(code: string, count = 60) {
  const [entries, setEntries] = useState<(LogEntry & { id: string })[]>([]);
  useEffect(() => onValue(query(ref(firebase().db, paths.log(code)), limitToLast(count)), snapshot => {
    const list: (LogEntry & { id: string })[] = [];
    snapshot.forEach(child => { const parsed = logEntrySchema.safeParse(child.val()); if (parsed.success && child.key) list.push({ ...parsed.data, id: child.key }); });
    setEntries(list.sort((a, b) => b.rev - a.rev || b.at - a.at));
  }), [code, count]);
  return entries;
}
