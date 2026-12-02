// Haptik & Klang – beides optional und pro Gerät abschaltbar.
// iOS Safari kennt navigator.vibrate nicht; ab iOS 18 löst das Umschalten eines <input switch> eine
// System-Haptik aus. Dieser Weg wird nur genutzt, wenn vibrate fehlt.
const PREFS_KEY = 'fd-prefs';
export interface DevicePrefs { haptics: boolean; sounds: boolean; theme: 'system' | 'light' | 'dark'; confetti: boolean }
const defaults: DevicePrefs = { haptics: true, sounds: false, theme: 'system', confetti: true };

export function getPrefs(): DevicePrefs {
  try {
    return { ...defaults, ...(JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<DevicePrefs>) };
  } catch {
    return defaults;
  }
}
const prefSubs = new Set<() => void>();
export function setPrefs(p: Partial<DevicePrefs>) {
  localStorage.setItem(PREFS_KEY, JSON.stringify({ ...getPrefs(), ...p }));
  prefSubs.forEach(fn => fn());
}
export function onPrefs(fn: () => void) {
  prefSubs.add(fn);
  return () => { prefSubs.delete(fn); };
}

let switchLabel: HTMLLabelElement | null = null;
export function haptic(kind: 'light' | 'medium' | 'success' = 'light') {
  if (!getPrefs().haptics) return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'success' ? [12, 60, 18] : kind === 'medium' ? 18 : 8);
      return;
    }
    if (!switchLabel) {
      switchLabel = document.createElement('label');
      switchLabel.setAttribute('aria-hidden', 'true');
      switchLabel.style.cssText = 'position:fixed;left:-100px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.tabIndex = -1;
      switchLabel.appendChild(input);
      document.body.appendChild(switchLabel);
    }
    switchLabel.click();
    if (kind === 'success') setTimeout(() => switchLabel?.click(), 90);
  } catch {
    /* Haptik ist optional */
  }
}

// ───── Klang (synthetisiert, keine Audiodateien/Lizenzen nötig) ─────
let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (!getPrefs().sounds) return null;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}
function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.08, delay = 0) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
export const sound = {
  tick: () => tone(1800, 0.035, 'square', 0.025),
  pop: () => tone(660, 0.12, 'triangle', 0.08),
  win: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.35, 'triangle', 0.07, i * 0.09)),
  reveal: () => [392, 523.25, 659.25].forEach((f, i) => tone(f, 0.5, 'sine', 0.06, i * 0.12)),
};
