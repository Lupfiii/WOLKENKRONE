// Kalibrierung: (1) Audio-/Touch-Latenz per Mittippen zum Metronom, (2) visueller Feinabgleich.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '../../audio/engine';
import { ContextClock } from '../../audio/clock';
import { SliderSetting, TopBar } from '../components';
import { Icon } from '../icons';
import { checkGlobalAchievements, nav, preview, sfx, store, toast, ui, useStore } from '../store';

const BPM = 100;
const TAPS = 16;

export function CalibrationScreen(): JSX.Element {
  const st = useStore();
  const settings = st.save.settings;
  const [step, setStep] = useState<'intro' | 'audio' | 'audioDone' | 'visual'>('intro');
  const [taps, setTaps] = useState<number[]>([]);
  const [result, setResult] = useState<number | null>(null);
  const [beatFlash, setBeatFlash] = useState(0);
  const clock = useRef(new ContextClock(audio));
  const startCtx = useRef(0);
  const timer = useRef(0);
  const scheduled = useRef(0);
  const visRef = useRef<HTMLCanvasElement>(null);

  const period = 60 / BPM;
  const stopMetronome = (): void => {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = 0;
  };
  // Metronom präzise über die Audio-Uhr einplanen (Look-ahead-Scheduler)
  const startMetronome = async (): Promise<void> => {
    await audio.unlock();
    preview.stop(0.3);
    const ctx = audio.ctx!;
    startCtx.current = ctx.currentTime + 0.4;
    scheduled.current = 0;
    stopMetronome();
    const tick = (): void => {
      const c = audio.ctx;
      if (!c) return;
      while (startCtx.current + scheduled.current * period < c.currentTime + 0.25) {
        const k = scheduled.current;
        sfx.play(k % 4 === 0 ? 'metroHi' : 'metroLo', { when: startCtx.current + k * period, volume: 1 });
        scheduled.current++;
      }
      clock.current.sync();
    };
    tick();
    timer.current = window.setInterval(tick, 40);
  };
  useEffect(() => () => stopMetronome(), []);

  // Takt-Blinken (visuell, an hörbarer Zeit ausgerichtet inkl. visuellem Offset)
  useEffect(() => {
    let raf = 0;
    const loop = (): void => {
      raf = requestAnimationFrame(loop);
      if (!timer.current || !audio.ctx) return;
      clock.current.sync();
      const tNow = clock.current.ctxAt(performance.now()) - settings.audioOffsetMs / 1000 * (step === 'visual' ? 1 : 0) - (step === 'visual' ? settings.visualOffsetMs / 1000 : 0);
      const ph = ((tNow - startCtx.current) / period) % 1;
      setBeatFlash(ph < 0 ? 0 : Math.exp(-ph * 8));
      const c = visRef.current;
      if (c && step === 'visual') drawVisual(c, ph);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [step, settings.audioOffsetMs, settings.visualOffsetMs]);

  const onTap = (e: PointerEvent): void => {
    e.preventDefault();
    if (step !== 'audio') return;
    const t = clock.current.ctxAt(e.timeStamp > 0 && performance.now() - e.timeStamp < 1000 ? e.timeStamp : performance.now());
    const rel = (t - startCtx.current) / period;
    if (rel < 3.5) return; // Einzähler
    const k = Math.round(rel);
    const off = t - (startCtx.current + k * period);
    if (Math.abs(off) > period * 0.45) return;
    const next = [...taps, off];
    setTaps(next);
    if (next.length >= TAPS) {
      stopMetronome();
      const sorted = [...next].sort((a, b) => a - b);
      // getrimmter Mittelwert (mittlere 60 %)
      const trim = sorted.slice(Math.floor(TAPS * 0.2), Math.ceil(TAPS * 0.8));
      const mean = trim.reduce((a, b) => a + b, 0) / trim.length;
      setResult(Math.round(mean * 1000));
      setStep('audioDone');
      sfx.play('clear', { volume: 0.6 });
    }
  };
  const accept = (): void => {
    if (result === null) return;
    store.updateSave(s => {
      s.settings.audioOffsetMs = Math.max(-300, Math.min(500, result));
      s.profile.calibrated = true;
    }, true);
    checkGlobalAchievements();
    toast('Kalibriert', `Audio-Offset: ${result} ms`, 'tune');
    setStep('visual');
    void startMetronome();
  };
  const spread = taps.length > 2 ? Math.sqrt(taps.reduce((a, b) => a + b * b, 0) / taps.length - Math.pow(taps.reduce((a, b) => a + b, 0) / taps.length, 2)) * 1000 : 0;

  return (
    <>
      <TopBar title="Kalibrierung" onBack={() => { stopMetronome(); nav.back(); }} />
      {step === 'intro' && (
        <div class="col stagger">
          <div class="glass card">
            <b class="display">Warum kalibrieren?</b>
            <p class="muted" style={{ lineHeight: 1.45 }}>
              Kopfhörer (vor allem Bluetooth), Lautsprecher und Touchscreen verzögern Ton und Eingabe unterschiedlich. PHOTONE misst diese
              Verzögerung, damit PERFECT+ genau dort liegt, wo du den Beat hörst.
            </p>
            <p class="muted" style={{ lineHeight: 1.45 }}>Nutze dieselben Kopfhörer wie beim Spielen. Tippe im Takt der Klicks – nach vier Einzählern werden {TAPS} Taps gemessen.</p>
          </div>
          <div class="glass card row">
            <span class="muted" style={{ flex: 1 }}>Aktueller Audio-Offset</span>
            <b class="display mono">{settings.audioOffsetMs} ms</b>
          </div>
          <button class="btn primary big block" onClick={() => { ui('uiSelect'); setTaps([]); setResult(null); setStep('audio'); void startMetronome(); }}>
            <Icon name="metronome" /> Messung starten
          </button>
          <button class="btn block" onClick={() => { ui('uiSelect'); setStep('visual'); void startMetronome(); }}>
            Nur visuellen Abgleich
          </button>
        </div>
      )}
      {step === 'audio' && (
        <div class="col">
          <div class="calib-stage glass">
            <div class="calib-pulse" style={{ transform: `scale(${0.6 + beatFlash * 0.5})`, opacity: 0.4 + beatFlash * 0.6 }} />
          </div>
          <div class="dots">{Array.from({ length: TAPS }, (_, i) => <i key={i} class={i < taps.length ? 'on' : ''} />)}</div>
          <div class="tap-zone" onPointerDown={onTap as unknown as (e: Event) => void}>
            TIPPE IM TAKT
          </div>
          <p class="muted" style={{ textAlign: 'center', fontSize: '13px' }}>
            {taps.length ? `Letzter Tap: ${(taps[taps.length - 1] * 1000).toFixed(0)} ms` : 'Hör auf die Klicks, nicht auf das Licht.'}
          </p>
        </div>
      )}
      {step === 'audioDone' && result !== null && (
        <div class="col stagger">
          <div class="glass card" style={{ textAlign: 'center' }}>
            <small class="muted">Gemessene Verzögerung</small>
            <div class="display" style={{ fontSize: '44px', fontWeight: 800 }}>{result} ms</div>
            <small class="muted">Streuung ±{spread.toFixed(0)} ms {spread > 35 ? '– etwas unregelmäßig, ggf. wiederholen' : '– gut'}</small>
          </div>
          <button class="btn primary big block" onClick={accept}>Übernehmen</button>
          <button class="btn block" onClick={() => { setTaps([]); setResult(null); setStep('audio'); void startMetronome(); }}>Wiederholen</button>
        </div>
      )}
      {step === 'visual' && (
        <div class="col">
          <div class="glass" style={{ overflow: 'hidden' }}>
            <canvas ref={visRef} style={{ width: '100%', height: '220px', display: 'block' }} />
          </div>
          <p class="muted" style={{ fontSize: '13.5px', lineHeight: 1.4 }}>
            Die Kugel soll die Linie genau mit dem Klick berühren. Verschiebe den Regler, bis Bild und Ton übereinstimmen.
          </p>
          <div class="glass">
            <SliderSetting label="Visueller Offset" hint="Positiv = Noten erscheinen später" value={settings.visualOffsetMs} min={-120} max={120} step={2} format={v => `${v > 0 ? '+' : ''}${v} ms`} onInput={v => store.updateSave(s => { s.settings.visualOffsetMs = v; })} />
            <SliderSetting label="Audio-Offset" hint="Feinkorrektur der Messung" value={settings.audioOffsetMs} min={-150} max={400} step={1} format={v => `${v} ms`} onInput={v => store.updateSave(s => { s.settings.audioOffsetMs = v; })} />
          </div>
          <button class="btn primary block" onClick={() => { stopMetronome(); ui('uiSelect'); nav.back(); }}>Fertig</button>
        </div>
      )}
    </>
  );
}

function drawVisual(c: HTMLCanvasElement, ph: number): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = c.clientWidth;
  const H = c.clientHeight;
  if (c.width !== Math.round(W * dpr)) {
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
  }
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const lineY = H * 0.78;
  const p = ph < 0 ? 0 : ph;
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(20, lineY - 1, W - 40, 2);
  const flash = Math.exp(-p * 10);
  ctx.fillStyle = `rgba(150,230,255,${0.3 + flash * 0.7})`;
  ctx.fillRect(20, lineY - 2, W - 40, 4);
  // Kugel fällt in einer Periode von oben zur Linie (Ankunft bei ph = 0/1)
  const k = p;
  const y = 20 + (lineY - 20) * k;
  const g = ctx.createRadialGradient(W / 2, y, 0, W / 2, y, 22);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.4, '#8b6bff');
  g.addColorStop(1, 'rgba(139,107,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(W / 2 - 24, y - 24, 48, 48);
  if (flash > 0.05) {
    ctx.strokeStyle = `rgba(255,255,255,${flash})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W / 2, lineY, 24 + (1 - flash) * 40, 0, Math.PI * 2);
    ctx.stroke();
  }
}
