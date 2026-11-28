// Abspielen der Cinematic-Timelines auf dem TV: Uhr je Szene, Kamera-/Farb-/Letterbox-Ebenen, Blitze, Partikel,
// Musik-Schwellen. Regiesteuerung über state.cinema (gilt nur für die aktuelle Szene): skip → Endzustand,
// replay → Szene neu aufbauen und von vorn, hold → anhalten (auch CSS-Animationen), play → fortsetzen.
import { useEffect, useRef, useState } from 'react';
import type { Quality } from '../../packages/contracts/index.js';
import type { PublicState } from '../../packages/core/index.js';
import { audio } from '../../packages/audio/engine.js';
import { Particles } from '../../packages/graphics/Particles.js';
import { eventsBetween, frameAt, restingFrame, timelineFor, type CinemaFrame, type Cue } from '../../packages/graphics/cinema.js';

export interface CinemaView {
  frame: CinemaFrame;
  /** Timeline ist durchgelaufen (oder es gibt keine). */
  settled: boolean;
  /** Szene im Endzustand zeigen (bereits gesehen, Standbild oder von der Regie übersprungen). */
  skipped: boolean;
  /** Zähler für erzwungenen Neuaufbau der Szene (Wiederholen). */
  take: number;
  held: boolean;
  events: (Cue & { key: string })[];
}

export function useCinema(state: PublicState, quality: Quality, baseSettled: boolean, live: boolean): CinemaView {
  const timeline = timelineFor(state.phase);
  const control = state.cinema;
  const [view, setView] = useState<CinemaView>(() => initial());
  const clock = useRef({ start: performance.now(), heldAt: 0, last: 0 });
  const handled = useRef<number | undefined>(undefined);

  function initial(): CinemaView {
    const skip = baseSettled || control?.action === 'skip' || !timeline || quality === 'static';
    return { frame: timeline && !skip ? frameAt(timeline, 0) : restingFrame, settled: skip, skipped: skip, take: 0, held: control?.action === 'hold', events: [] };
  }

  // Szenenwechsel: Uhr neu, Steuerbefehle dieser Szene als bereits bekannt markieren.
  useEffect(() => {
    clock.current = { start: performance.now(), heldAt: control?.action === 'hold' ? performance.now() : 0, last: 0 };
    handled.current = control?.nonce;
    setView(initial());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.scene]);

  // Regiebefehle (neue Nonce) anwenden.
  useEffect(() => {
    if (!control || control.nonce === handled.current) return;
    handled.current = control.nonce;
    const now = performance.now();
    if (control.action === 'skip') { clock.current.heldAt = 0; setView(current => ({ ...current, frame: restingFrame, settled: true, skipped: true, held: false, events: [] })); if (live) audio.swell(0, 300); }
    if (control.action === 'replay') {
      clock.current = { start: now, heldAt: 0, last: 0 };
      setView(current => ({ frame: timeline ? frameAt(timeline, 0) : restingFrame, settled: !timeline, skipped: false, take: current.take + 1, held: false, events: [] }));
    }
    if (control.action === 'hold' && !clock.current.heldAt) { clock.current.heldAt = now; setView(current => ({ ...current, held: true })); }
    if (control.action === 'play' && clock.current.heldAt) {
      clock.current.start += now - clock.current.heldAt; clock.current.heldAt = 0;
      setView(current => ({ ...current, held: false }));
    }
  }, [control, timeline, live]);

  // Uhr: Ebenen und Ereignisse bis zum Ende der Timeline.
  useEffect(() => {
    if (!timeline || view.settled || view.held) return;
    let frame = 0;
    const tick = () => {
      const t = performance.now() - clock.current.start;
      const from = clock.current.last;
      clock.current.last = t;
      const fresh = eventsBetween(timeline, from, t).map(cue => ({ ...cue, key: `${view.take}-${cue.at}-${cue.kind}` }));
      const next = frameAt(timeline, t);
      if (live) {
        for (const cue of timeline.cues) if (cue.kind === 'music' && cue.at > from && cue.at <= t) audio.swell(cue.swell, cue.ms);
      }
      setView(current => {
        const same = JSON.stringify(current.frame) === JSON.stringify(next);
        if (same && !fresh.length && t < timeline.duration) return current;
        return { ...current, frame: next, events: [...current.events, ...fresh].filter(cue => t - cue.at < 5000), settled: t >= timeline.duration ? true : current.settled };
      });
      if (t < timeline.duration) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [timeline, view.settled, view.held, view.take, live]);

  return view;
}

/** Kinoebenen über der Szene: Farbkorrektur, Letterbox, Blitze, Partikel. */
export function CinemaLayers({ view, state, quality }: { view: CinemaView; state: PublicState; quality: Quality }) {
  const team = state.phase === 'WINNER_REVEAL' && state.winner ? state.teams[state.winner]
    : state.islands[state.islandIndex]?.owner ? state.teams[state.islands[state.islandIndex].owner!] : undefined;
  return <>
    <div className={`tv-grade tv-grade--${view.frame.grade.grade}`} style={{ transitionDuration: `${view.frame.grade.ms}ms` }} aria-hidden="true" />
    <div className={`tv-letterbox ${view.frame.letterbox ? 'is-on' : ''}`} aria-hidden="true"><i /><i /></div>
    {view.events.map(cue => {
      if (cue.kind === 'flash') return <div key={cue.key} className="tv-flash" style={{ background: cue.color }} aria-hidden="true" />;
      if (cue.kind === 'particles' && quality === 'cinema') {
        const colors = cue.team && team ? [team.color, team.secondary ?? '#fff0c4', '#e6c98a'] : undefined;
        return <div key={cue.key} className="tv-cinema-particles" aria-hidden="true"><Particles kind={cue.particles} burst density={cue.density} colors={colors} /></div>;
      }
      if (cue.kind === 'caption') return <p key={cue.key} className="tv-caption" style={{ animationDuration: `${cue.ms}ms` }}>{cue.text}</p>;
      return null;
    })}
  </>;
}
