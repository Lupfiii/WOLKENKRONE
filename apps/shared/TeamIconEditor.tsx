// Team-Icon-Editor: Foto aus der Galerie oder Kamera, quadratisch zuschneiden (ziehen, zoomen, Zwei-Finger-Zoom),
// Live-Vorschau im Teamwappen, Kompression auf ≤ 512 px / ≈ ≤ 150 KB, Speichern/Ersetzen/Entfernen in Echtzeit.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Crest, CrestShape } from '../../packages/contracts/index.js';
import { explainError } from '../../packages/net/firebase.js';
import { removeTeamIcon, saveTeamIcon } from '../../packages/net/teamIcons.js';
import { Button, Icon, TeamCrest, useTeamIcon, useUi } from '../../packages/ui/index.js';
import { checkSourceFile, cropSource, dataUrlBytes, defaultCrop, encodeIcon, panCrop, type Crop } from '../../packages/ui/teamIcon.js';

const VIEW = 260;

export interface IconTeam { id: string; name: string; color: string; secondary?: string; shape?: CrestShape; crest: Crest }

export function TeamIconEditor({ code, uid, team, onDone }: { code: string; uid: string; team: IconTeam; onDone?: () => void }) {
  const { toast, confirm } = useUi();
  const current = useTeamIcon(team.id);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<Crop>(defaultCrop);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

  // Ausschnitt zeichnen und (gedrosselt) eine kleine Vorschau für das Wappen erzeugen.
  useEffect(() => {
    if (!image || !canvas.current) return;
    const context = canvas.current.getContext('2d');
    if (!context) return;
    const { sx, sy, size } = cropSource(image.naturalWidth, image.naturalHeight, crop);
    context.clearRect(0, 0, VIEW, VIEW);
    context.drawImage(image, sx, sy, size, size, 0, 0, VIEW, VIEW);
    const frame = requestAnimationFrame(() => { try { setPreview(canvas.current!.toDataURL('image/jpeg', 0.7)); } catch { /* ignorieren */ } });
    return () => cancelAnimationFrame(frame);
  }, [image, crop]);

  const load = (file: File | undefined) => {
    if (!file) return;
    const problem = checkSourceFile(file);
    if (problem) { toast(problem, 'error'); return; }
    const url = URL.createObjectURL(file);
    const element = new Image();
    element.onload = () => { setImage(element); setCrop(defaultCrop); URL.revokeObjectURL(url); };
    element.onerror = () => { URL.revokeObjectURL(url); toast('Dieses Bildformat kann der Browser nicht öffnen – bitte JPEG oder PNG wählen.', 'error'); };
    element.src = url;
  };

  const down = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: crop.zoom };
    }
  };
  const move = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const last = pointers.current.get(event.pointerId);
    if (!last || !image) return;
    const next = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, next);
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const zoom = Math.max(1, Math.min(4, pinch.current.zoom * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.current.distance)));
      setCrop(value => ({ ...value, zoom }));
      return;
    }
    const scale = VIEW / event.currentTarget.getBoundingClientRect().width;
    setCrop(value => panCrop(value, image.naturalWidth, image.naturalHeight, (next.x - last.x) * scale, (next.y - last.y) * scale, VIEW));
  };
  const up = (event: ReactPointerEvent<HTMLCanvasElement>) => { pointers.current.delete(event.pointerId); if (pointers.current.size < 2) pinch.current = null; };

  const save = async () => {
    if (!image) return;
    setBusy(true);
    try {
      const data = encodeIcon(image, crop);
      await saveTeamIcon(code, team.id, uid, data);
      toast(`Team-Icon gespeichert (${Math.round(dataUrlBytes(data) / 1024)} KB).`, 'ok');
      setImage(null); onDone?.();
    } catch (error) {
      const message = explainError(error);
      toast(/abgelehnt|PERMISSION/i.test(message) ? 'Keine Berechtigung, dieses Team-Icon zu ändern.' : message, 'error');
    } finally { setBusy(false); }
  };
  const reset = async () => {
    if (!await confirm({ title: 'Foto entfernen?', body: `${team.name} erhält wieder das Standardwappen.`, confirm: 'Entfernen', danger: true })) return;
    setBusy(true);
    try { await removeTeamIcon(code, team.id); toast('Standardwappen aktiv.', 'ok'); onDone?.(); }
    catch (error) { toast(/abgelehnt|PERMISSION/i.test(explainError(error)) ? 'Keine Berechtigung, dieses Team-Icon zu ändern.' : explainError(error), 'error'); }
    finally { setBusy(false); }
  };

  return <div className="team-icon-editor" style={{ '--team': team.color } as React.CSSProperties}>
    <div className="team-icon-editor__preview" aria-label="Vorschau">
      <TeamCrest crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={96} photo={image ? preview : current ?? null} />
      <div><b>{team.name}</b><small>{image ? 'Vorschau – noch nicht gespeichert' : current ? 'Eigenes Foto aktiv' : 'Standardwappen aktiv'}</small></div>
    </div>
    {image ? <>
      <canvas ref={canvas} width={VIEW} height={VIEW} className="team-icon-editor__crop" data-testid="icon-crop"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={event => setCrop(value => ({ ...value, zoom: Math.max(1, Math.min(4, value.zoom * (event.deltaY < 0 ? 1.08 : 0.93))) }))}
        aria-label="Ausschnitt: ziehen zum Verschieben, zwei Finger oder Regler zum Zoomen" />
      <label className="team-icon-editor__zoom"><Icon name="search" size={16} />
        <input className="wk-range" type="range" min={1} max={4} step={0.01} value={crop.zoom} onChange={event => setCrop({ ...crop, zoom: event.target.valueAsNumber })} aria-label="Zoom" />
      </label>
      <div className="admin-row">
        <Button variant="ember" icon="save" busy={busy} onClick={() => void save()} data-testid="icon-save">Als Team-Icon speichern</Button>
        <Button variant="ghost" onClick={() => setImage(null)}>Abbrechen</Button>
      </div>
    </> : <div className="admin-row team-icon-editor__actions">
      <Button icon="eye" onClick={() => gallery.current?.click()} data-testid="icon-gallery">Foto aus Galerie</Button>
      <Button icon="star" onClick={() => camera.current?.click()}>Foto aufnehmen</Button>
      {current && <Button variant="ghost" danger icon="trash" busy={busy} onClick={() => void reset()} data-testid="icon-remove">Standardwappen verwenden</Button>}
    </div>}
    <input ref={gallery} type="file" accept="image/*" hidden data-testid="icon-file" onChange={event => { load(event.target.files?.[0]); event.target.value = ''; }} />
    <input ref={camera} type="file" accept="image/*" capture="user" hidden onChange={event => { load(event.target.files?.[0]); event.target.value = ''; }} />
    <p className="wk-muted team-icon-editor__hint">Das Foto wird auf 512 × 512 Pixel verkleinert und komprimiert (meist unter 100 KB). Es ist für alle Geräte dieses Raums sichtbar.</p>
  </div>;
}
