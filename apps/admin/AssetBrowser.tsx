// Asset-Übersicht der Regie: Pakete mit Lizenz und Status, alle ausgelieferten Dateien mit Größe, Zweck und Vorschau.
import { useMemo, useState } from 'react';
import { ASSETS, PACKS, packSummary, type AssetKind, type PackId } from '../../packages/assets/registry.js';
import { musicTracks } from '../../packages/audio/music/tracks.js';
import { Button, Icon, Panel, Select, TextInput, cx } from '../../packages/ui/index.js';

// Nur Vorschau-URLs (die Dateien werden ohnehin ausgeliefert).
const urls = import.meta.glob<string>(['../../packages/ui/sprites/**/*.webp', '../../packages/graphics/art/*.png', '../../packages/audio/**/*.mp3'], { eager: true, query: '?url', import: 'default' });
const urlFor = (path: string) => urls[`../../${path}`];
const KIND_LABEL: Record<AssetKind, string> = { 'ui-sprite': 'UI-Grafik', 'icon-atlas': 'Icon-Atlas', model: '3D-Modell', image: 'Bild', music: 'Musik', sfx: 'Effekt', 'crest-sprite': 'Wappen-Sprite', favicon: 'Symbol', report: 'Bericht' };
const size = (bytes: number) => bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export function AssetBrowser() {
  const [pack, setPack] = useState<PackId | ''>('');
  const [kind, setKind] = useState<AssetKind | ''>('');
  const [search, setSearch] = useState('');
  const [playing, setPlaying] = useState<HTMLAudioElement | null>(null);
  const summary = useMemo(packSummary, []);
  const total = ASSETS.reduce((sum, asset) => sum + asset.bytes, 0);
  const files = ASSETS.filter(asset => (!pack || asset.pack === pack) && (!kind || asset.kind === kind) && (!search || asset.path.toLowerCase().includes(search.toLowerCase())));
  const play = (path: string) => {
    playing?.pause();
    const url = urlFor(path);
    if (!url) return;
    const audio = new Audio(url); audio.volume = 0.6; void audio.play().catch(() => undefined);
    setPlaying(audio);
  };
  return <div className="assets">
    <header className="qm__head">
      <div><p className="wk-eyebrow">Asset-Registry</p><h2 className="wk-display">Lizenzen &amp; Dateien</h2></div>
      <p className="qm__stats"><span className="wk-chip">{ASSETS.length} Dateien</span><span className="wk-chip">{size(total)}</span>
        <span className="wk-chip">{summary.filter(item => item.pack.status === 'pending' && item.files).length} Lizenz offen</span></p>
    </header>
    <div className="assets__packs">
      {summary.filter(item => item.files).map(({ pack: item, files: count, bytes }) => <article key={item.id} className={cx('assets__pack', item.status === 'pending' && 'is-pending', pack === item.id && 'is-active')}>
        <header><b>{item.name}</b><span className={cx('wk-chip', item.status === 'pending' ? 'assets__warn' : 'assets__ok')}>{item.status === 'pending' ? 'Lizenz zu bestätigen' : 'geprüft'}</span></header>
        <p className="wk-muted">{item.author} · {item.source}</p>
        <p><Icon name="scroll" size={14} /> {item.licenseUrl ? <a href={item.licenseUrl} target="_blank" rel="noreferrer">{item.license}</a> : item.license}</p>
        {item.attribution && <p><Icon name="quill" size={14} /> {item.attributionRequired ? 'Pflicht' : 'Erbeten'}: „{item.attribution}“</p>}
        {item.notes && <p className="wk-muted">{item.notes}</p>}
        <footer><span>{count} Dateien · {size(bytes)}</span><Button size="s" variant="ghost" onClick={() => setPack(pack === item.id ? '' : item.id)}>{pack === item.id ? 'Alle zeigen' : 'Dateien'}</Button></footer>
      </article>)}
    </div>
    <Panel variant="header" title={`Dateien (${files.length})`} icon="chest">
      <div className="qm__filters assets__filters">
        <TextInput value={search} onChange={event => setSearch(event.target.value)} placeholder="Pfad suchen …" aria-label="Dateien durchsuchen" />
        <Select value={pack} onChange={event => setPack(event.target.value as PackId | '')} aria-label="Paket"><option value="">Alle Pakete</option>{Object.values(PACKS).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
        <Select value={kind} onChange={event => setKind(event.target.value as AssetKind | '')} aria-label="Art"><option value="">Alle Arten</option>{(Object.keys(KIND_LABEL) as AssetKind[]).map(item => <option key={item} value={item}>{KIND_LABEL[item]}</option>)}</Select>
      </div>
      <table className="assets__table">
        <thead><tr><th>Vorschau</th><th>Datei</th><th>Art</th><th>Paket</th><th>Zweck</th><th>Größe</th></tr></thead>
        <tbody>{files.slice(0, 300).map(asset => {
          const url = urlFor(asset.path);
          const track = asset.kind === 'music' ? musicTracks.find(item => asset.path.endsWith(`/${item.file}`)) : undefined;
          return <tr key={asset.path}>
            <td>{(asset.kind === 'ui-sprite' || asset.kind === 'icon-atlas' || asset.kind === 'image') && url ? <img src={url} alt="" loading="lazy" />
              : (asset.kind === 'music' || asset.kind === 'sfx') && url ? <Button size="s" icon="play" onClick={() => play(asset.path)} aria-label={`${asset.path} abspielen`}>Hören</Button> : null}</td>
            <td><code>{asset.path.split('/').slice(-2).join('/')}</code>{track && <small className="assets__track"><a href={track.page} target="_blank" rel="noreferrer">{track.title}</a> – {track.author} ({track.license})</small>}</td>
            <td>{KIND_LABEL[asset.kind]}</td><td>{PACKS[asset.pack].name.split(' (')[0]}</td><td className="wk-muted">{asset.purpose}</td><td className="wk-num">{size(asset.bytes)}</td>
          </tr>;
        })}</tbody>
      </table>
      {playing && <Button size="s" variant="ghost" icon="mute" onClick={() => { playing.pause(); setPlaying(null); }}>Wiedergabe stoppen</Button>}
    </Panel>
  </div>;
}
