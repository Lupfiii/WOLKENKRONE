// Platzhalter – wird durch den vollständigen Editor ersetzt.
import type { JSX } from 'preact';
import { TopBar } from '../components';

export function EditorScreen(_p: { params?: unknown }): JSX.Element {
  return (
    <>
      <TopBar title="Song-Editor" />
      <p class="muted">Editor wird geladen …</p>
    </>
  );
}
