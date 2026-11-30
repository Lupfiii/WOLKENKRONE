// Credits & Lizenzen.
import type { JSX } from 'preact';
import { TopBar } from '../components';
import { useStore } from '../store';

export function CreditsScreen(): JSX.Element {
  const st = useStore();
  return (
    <>
      <TopBar title="Credits" />
      <div class="glass card col" style={{ gap: '6px' }}>
        <b class="display">PHOTONE</b>
        <span class="muted" style={{ fontSize: '14px', lineHeight: 1.45 }}>
          Ein eigenständiges Rhythmusspiel. Spielmechanik inspiriert vom Genre der Drei-Spur-Tap/Hold/Swipe-Spiele – Code, Grafik, Musik
          und Klangeffekte sind vollständige Eigenentwicklungen.
        </span>
      </div>
      <div class="section-title">Musik</div>
      <div class="glass card col" style={{ gap: '10px' }}>
        <span class="muted" style={{ fontSize: '13.5px', lineHeight: 1.45 }}>
          Alle eingebauten Songs wurden von PHOTONE Studio komponiert und vollständig per Code synthetisiert (keine Samples, keine
          Fremdaufnahmen). Lizenz: CC0 1.0. Die Künstlernamen sind fiktive Projektnamen.
        </span>
        {st.builtin.map(s => (
          <div key={s.id} class="row" style={{ fontSize: '14px' }}>
            <b style={{ flex: 1 }}>{s.title}</b>
            <span class="muted">{s.artist} · {s.genre}</span>
          </div>
        ))}
      </div>
      <div class="section-title">Schriften & Bibliotheken</div>
      <div class="glass card col" style={{ gap: '6px', fontSize: '13.5px' }}>
        <span><b>Unbounded</b> – SIL Open Font License 1.1 (via Fontsource)</span>
        <span><b>Outfit</b> – SIL Open Font License 1.1 (via Fontsource)</span>
        <span><b>Preact</b> – MIT-Lizenz</span>
        <span><b>fflate</b> – MIT-Lizenz (ZIP-Export im Editor)</span>
        <span class="muted">Icons, Shader, Cover-Motive und Klangeffekte: Eigenentwicklung.</span>
      </div>
      <div class="section-title">Eigene Songs</div>
      <div class="glass card">
        <span class="muted" style={{ fontSize: '13.5px', lineHeight: 1.45 }}>
          Über den Editor importierte Audiodateien bleiben ausschließlich lokal auf diesem Gerät (IndexedDB) und werden nicht hochgeladen.
          Achte beim Teilen exportierter Pakete auf die Rechte an der Musik.
        </span>
      </div>
      <div style={{ height: '16px' }} />
    </>
  );
}
