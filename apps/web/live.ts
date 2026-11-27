import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { ackSchema, viewSchema, type Action, type View } from '../../packages/contracts/index.js';

function commandId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export function useLive(studio: boolean, companion: boolean) {
  const [key, setKey] = useState(() => studio ? sessionStorage.getItem('nexus-key') ?? '' : '');
  const [view, setView] = useState<View>();
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const socketRef = useRef<ReturnType<typeof io> | null>(null);
  useEffect(() => {
    setConnected(false);
    setView(undefined);
    const socket = io({
      auth: callback => callback({
        ...(studio && key ? { operatorKey: key } : {}),
        ...(companion ? { playerToken: localStorage.getItem('nexus-player') ?? undefined } : {}),
      }),
    });
    socketRef.current = socket;
    socket.on('snapshot', (data: unknown) => {
      const parsed = viewSchema.safeParse(data);
      if (parsed.success) {
        setView(parsed.data);
        setConnected(true);
        if (studio && key && parsed.data.role !== 'operator') setError('Regieschlüssel ungültig.');
      }
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));
    return () => { socket.disconnect(); socketRef.current = null; };
  }, [key, studio, companion]);

  function authenticate(value: string) {
    sessionStorage.setItem('nexus-key', value);
    setError('');
    setKey(value);
  }

  async function command(action: Action) {
    const socket = socketRef.current;
    if (!view || !connected || !socket?.connected || pending.current) return false;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const raw: unknown = await socket.timeout(3500).emitWithAck('command', {
        version: 1, id: commandId(), sessionId: view.session.id,
        expectedRevision: view.session.revision, action,
      });
      const ack = ackSchema.parse(raw);
      if (ack.playerToken) localStorage.setItem('nexus-player', ack.playerToken);
      if (!ack.accepted) setError(ack.error ?? 'Aktion abgelehnt.');
      return ack.accepted;
    } catch {
      setError('Keine Bestätigung. Prüfe den aktuellen Stand vor einem erneuten Versuch.');
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { view, connected, error, busy, command, authenticate };
}

export type Live = ReturnType<typeof useLive>;
