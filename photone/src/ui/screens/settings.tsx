// Einstellungen: Audio, Timing, Gameplay, Grafik, Daten (Export/Import/Offline), Info.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { approachTime, sanitizeSettings, DEFAULT_SETTINGS, type Settings } from '../../core/settings';
import { newProfile } from '../../core/progression';
import { audio } from '../../audio/engine';
import { APP_VERSION } from '../../core/version';
import { exportSave, parseSave, writeSave } from '../../data/save';
import { cacheAllSongs } from '../../pwa/register';
import { SliderSetting, Segmented, Toggle, TopBar } from '../components';
import { Icon } from '../icons';
import { background, confirmModal, nav, store, toast, ui, useStore } from '../store';

export function SettingsScreen(): JSX.Element {
  const st = useStore();
  const s = st.save.settings;
  const [offline, setOffline] = useState<number | null>(null);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]): void => {
    store.updateSave(sv => {
      sv.settings = sanitizeSettings({ ...sv.settings, [k]: v });
    });
    if (k === 'musicVolume' || k === 'sfxVolume') audio.setVolumes(store.state.save.settings.musicVolume, store.state.save.settings.sfxVolume);
    if (k === 'quality') background?.setQuality(v as Settings['quality']);
  };
  const doExport = (): void => {
    const blob = exportSave(st.save);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `photone-spielstand-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('Spielstand exportiert', 'Die Datei liegt in deinen Downloads/Dateien.', 'download');
  };
  const doImport = (): void => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      if (f.size > 5_000_000) {
        toast('Datei zu groß', 'Spielstände sind normalerweise kleiner als 1 MB.', 'close');
        return;
      }
      const data = parseSave(await f.text());
      if (!data) {
        toast('Import fehlgeschlagen', 'Die Datei ist kein gültiger PHOTONE-Spielstand.', 'close');
        return;
      }
      confirmModal({
        title: 'Spielstand ersetzen?',
        text: `Der aktuelle Fortschritt wird durch den importierten Stand (Level-XP ${data.profile.xp}) ersetzt.`,
        confirm: 'Importieren',
        onConfirm: () => {
          writeSave(data);
          store.set({ save: data });
          audio.setVolumes(data.settings.musicVolume, data.settings.sfxVolume);
          toast('Spielstand importiert', undefined, 'upload');
        },
      });
    };
    input.click();
  };
  const doReset = (): void =>
    confirmModal({
      title: 'Fortschritt zurücksetzen?',
      text: 'Level, Rekorde, Erfolge und Statistiken werden gelöscht. Einstellungen und eigene Songs bleiben erhalten. Dies kann nicht rückgängig gemacht werden.',
      confirm: 'Zurücksetzen',
      danger: true,
      onConfirm: () => {
        store.updateSave(sv => {
          sv.profile = newProfile();
        }, true);
        toast('Fortschritt zurückgesetzt', undefined, 'refresh');
      },
    });
  const doOffline = async (): Promise<void> => {
    ui('uiSelect');
    const urls: string[] = ['songs/index.json'];
    for (const e of st.builtin) {
      const dir = e.path.slice(0, e.path.lastIndexOf('/') + 1);
      urls.push(e.path, `${dir}audio.mp3`);
      if (e.preview) urls.push(e.preview);
    }
    setOffline(0);
    const ok = await cacheAllSongs(urls, p => setOffline(p));
    setOffline(null);
    toast('Offline verfügbar', `${ok} von ${urls.length} Dateien gespeichert.`, 'download');
  };
  return (
    <>
      <TopBar title="Einstellungen" />
      <div class="section-title">Audio</div>
      <div class="glass">
        <SliderSetting label="Musik" value={Math.round(s.musicVolume * 100)} min={0} max={100} step={1} format={v => `${v} %`} onInput={v => set('musicVolume', v / 100)} />
        <SliderSetting label="Effekte" value={Math.round(s.sfxVolume * 100)} min={0} max={100} step={1} format={v => `${v} %`} onInput={v => set('sfxVolume', v / 100)} />
        <div class="setting">
          <div class="label"><b>Treffer-Sound</b><small>Akustisches Feedback bei Treffern</small></div>
        </div>
        <div style={{ padding: '0 16px 14px' }}>
          <Segmented value={s.hitSound} options={[{ v: 'off', label: 'Aus' }, { v: 'soft', label: 'Leise' }, { v: 'click', label: 'Klick' }]} onChange={v => set('hitSound', v)} />
        </div>
      </div>

      <div class="section-title">Timing</div>
      <div class="glass">
        <div class="setting">
          <div class="label"><b>Kalibrierung</b><small>Audio {s.audioOffsetMs} ms · Bild {s.visualOffsetMs} ms</small></div>
          <button class="btn" style={{ height: '38px', fontSize: '14px' }} onClick={() => { ui('uiSelect'); nav.push('calibration'); }}>Starten</button>
        </div>
        <SliderSetting label="Audio-Offset" hint="Positiv, wenn du gefühlt zu spät bewertet wirst" value={s.audioOffsetMs} min={-150} max={400} step={1} format={v => `${v} ms`} onInput={v => set('audioOffsetMs', v)} />
        <SliderSetting label="Visueller Offset" hint="Positiv = Noten erscheinen später" value={s.visualOffsetMs} min={-120} max={120} step={2} format={v => `${v > 0 ? '+' : ''}${v} ms`} onInput={v => set('visualOffsetMs', v)} />
        <div class="setting">
          <div class="label"><b>Automatische Kalibrierung</b><small>Gleicht den Audio-Offset nach jeder Runde vorsichtig an deine Trefferabweichung an</small></div>
          <Toggle on={s.autoCalibrate} label="Automatische Kalibrierung" onChange={v => set('autoCalibrate', v)} />
        </div>
      </div>

      <div class="section-title">Gameplay</div>
      <div class="glass">
        <SliderSetting label="Notengeschwindigkeit" hint={`Vorlauf ${approachTime(s.noteSpeed).toFixed(2)} s`} value={s.noteSpeed} min={1} max={12} step={0.5} format={v => v.toFixed(1)} onInput={v => set('noteSpeed', v)} />
        <SliderSetting label="Trefferlinie" hint="Höhe der Linie auf dem Bildschirm" value={Math.round(s.hitLinePosition * 100)} min={70} max={88} step={1} format={v => `${v} %`} onInput={v => set('hitLinePosition', v / 100)} />
        <SliderSetting label="Swipe-Empfindlichkeit" hint="Höher = kürzerer Wischweg" value={s.swipeSensitivity} min={0.6} max={1.6} step={0.05} format={v => `${Math.round(v * 100)} %`} onInput={v => set('swipeSensitivity', v)} />
        <div class="setting">
          <div class="label"><b>Früh/Spät anzeigen</b><small>Hinweis unter PERFECT/GOOD</small></div>
          <Toggle on={s.showEarlyLate} label="Früh/Spät anzeigen" onChange={v => set('showEarlyLate', v)} />
        </div>
      </div>

      <div class="section-title">Grafik</div>
      <div class="glass">
        <div class="setting"><div class="label"><b>Qualität</b><small>Auflösung, Partikel, Hintergrund</small></div></div>
        <div style={{ padding: '0 16px 14px' }}>
          <Segmented value={s.quality} options={[{ v: 'high', label: 'Hoch' }, { v: 'balanced', label: 'Ausgewogen' }, { v: 'low', label: 'Sparsam' }]} onChange={v => set('quality', v)} />
        </div>
        <SliderSetting label="Hintergrund abdunkeln" value={Math.round(s.backgroundDim * 100)} min={0} max={80} step={5} format={v => `${v} %`} onInput={v => set('backgroundDim', v / 100)} />
        <div class="setting">
          <div class="label"><b>Bewegung reduzieren</b><small>Kein Wackeln, ruhigere Übergänge</small></div>
          <Toggle on={s.reduceMotion} label="Bewegung reduzieren" onChange={v => set('reduceMotion', v)} />
        </div>
        <div class="setting">
          <div class="label"><b>FPS anzeigen</b><small>Bildrate im Spiel einblenden</small></div>
          <Toggle on={s.showFps} label="FPS anzeigen" onChange={v => set('showFps', v)} />
        </div>
      </div>

      <div class="section-title">Daten</div>
      <div class="glass">
        <div class="setting">
          <div class="label"><b>Alle Songs offline speichern</b><small>{offline !== null ? `Lädt … ${Math.round(offline * 100)} %` : 'Für Spielen ohne Internet (ca. 50 MB)'}</small></div>
          <button class="icon-btn" aria-label="Offline speichern" onClick={() => void doOffline()} disabled={offline !== null}><Icon name="download" /></button>
        </div>
        <div class="setting">
          <div class="label"><b>Spielstand exportieren</b><small>Sicherung als JSON-Datei</small></div>
          <button class="icon-btn" aria-label="Exportieren" onClick={doExport}><Icon name="upload" /></button>
        </div>
        <div class="setting">
          <div class="label"><b>Spielstand importieren</b><small>Aus einer Sicherungsdatei</small></div>
          <button class="icon-btn" aria-label="Importieren" onClick={doImport}><Icon name="download" /></button>
        </div>
        <div class="setting">
          <div class="label"><b>Einstellungen zurücksetzen</b></div>
          <button class="icon-btn" aria-label="Einstellungen zurücksetzen" onClick={() => { store.updateSave(sv => { sv.settings = { ...DEFAULT_SETTINGS }; }, true); audio.setVolumes(DEFAULT_SETTINGS.musicVolume, DEFAULT_SETTINGS.sfxVolume); toast('Einstellungen zurückgesetzt'); }}><Icon name="refresh" /></button>
        </div>
        <div class="setting">
          <div class="label"><b style={{ color: '#ffb3c1' }}>Fortschritt zurücksetzen</b></div>
          <button class="icon-btn" aria-label="Fortschritt zurücksetzen" onClick={doReset}><Icon name="trash" /></button>
        </div>
      </div>

      <div class="section-title">Info</div>
      <div class="glass">
        <button class="setting" style={{ width: '100%', background: 'none', border: 'none', textAlign: 'left' }} onClick={() => { ui('uiSelect'); nav.push('credits'); }}>
          <div class="label"><b>Credits & Lizenzen</b><small>Musik, Schriften, Technik</small></div>
          <Icon name="next" />
        </button>
        <button class="setting" style={{ width: '100%', background: 'none', border: 'none', textAlign: 'left' }} onClick={() => { ui('uiSelect'); nav.push('updates'); }}>
          <div class="label"><b>Update-Historie</b><small>Alle Versionen und Patch Notes · nach Updates suchen</small></div>
          <Icon name="next" />
        </button>
        <div class="setting">
          <div class="label"><b>Version</b><small>PHOTONE {APP_VERSION} · Audio {audio.ctx ? `${audio.ctx.sampleRate} Hz` : '–'} · Decoder-Versatz {(audio.decoderDelay * 1000).toFixed(1)} ms</small></div>
        </div>
      </div>
      <div style={{ height: '20px' }} />
    </>
  );
}
