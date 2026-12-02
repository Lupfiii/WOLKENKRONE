// Mehrstufiger Erstellungs-/Bearbeitungsprozess für Food-Einträge.
import { Camera, ClipboardPaste, ImagePlus, Link2, ListPlus, Loader2, Plus, Star, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cleanUrl, detectPlatform, extractUrl } from '../core/misc';
import { CUISINES, ORIGINS, costPerServing, todayIso, type Entry, type Ingredient } from '../core/model';
import { parseIngredientLine } from '../core/shopping';
import { formatEuro } from '../core/stats';
import { storePhoto } from '../data/images';
import { createEntry, deleteImages, friendlyError, updateEntry, type EntryDraft } from '../data/repo';
import { useAppState } from '../data/store';
import { useCategories } from '../app/derived';
import { goBack, navigate } from '../app/router';
import { Cover, Sheet, Stepper, TopBar } from '../ui/components';
import { haptic } from '../ui/feedback';
import { toast } from '../ui/toast';

const STEPS = ['Fotos & Name', 'Details', 'Rezept', 'Kosten & Erinnerungen'];
const DRAFT_KEY = 'fd-draft-entry';

interface Form {
  title: string;
  date: string;
  category: string;
  cuisine: string;
  origin: string;
  links: string[];
  description: string;
  ingredients: Ingredient[];
  servings: number;
  steps: string[];
  prepMinutes: string;
  totalCost: string;
  difficulty: number | null;
  note: string;
  memories: string;
  improvements: string;
  photoIds: string[];
  coverId: string | null;
  expectation: number | null;
}

function emptyForm(category: string): Form {
  return {
    title: '', date: todayIso(), category, cuisine: '', origin: '', links: [], description: '', ingredients: [], servings: 2, steps: [],
    prepMinutes: '', totalCost: '', difficulty: null, note: '', memories: '', improvements: '', photoIds: [], coverId: null, expectation: null,
  };
}

function fromEntry(e: Entry, uid: string): Form {
  return {
    title: e.title, date: e.date, category: e.category, cuisine: e.cuisine, origin: e.origin, links: e.links, description: e.description,
    ingredients: e.ingredients, servings: e.servings, steps: e.steps, prepMinutes: e.prepMinutes?.toString() ?? '',
    totalCost: e.totalCost != null ? String(e.totalCost).replace('.', ',') : '', difficulty: e.difficulty, note: e.notes[uid] ?? '',
    memories: e.memories, improvements: e.improvements, photoIds: e.photoIds, coverId: e.coverId, expectation: e.expectations[uid] ?? null,
  };
}

export function parseNum(v: string): number | null {
  const t = v.trim().replace(/\s/g, '').replace('€', '').replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

export function EntryWizard({ editId, fromBucketId, viaRoulette }: { editId?: string; fromBucketId?: string; viaRoulette?: boolean }) {
  const s = useAppState();
  const uid = s.user!.uid;
  const duoId = s.duo!.id;
  const categories = useCategories();
  const original = editId ? s.entries.find(e => e.id === editId) : undefined;
  const bucket = fromBucketId ? s.bucket.find(b => b.id === fromBucketId) : undefined;
  const isNew = !editId;

  const [form, setForm] = useState<Form>(() => {
    if (original) return fromEntry(original, uid);
    if (bucket) {
      const f = emptyForm(bucket.category || categories[0]!);
      return {
        ...f, title: bucket.title, cuisine: bucket.cuisine, origin: bucket.origin, links: [bucket.socialUrl, bucket.recipeUrl].filter((x): x is string => !!x),
        ingredients: bucket.ingredients, servings: bucket.servings, prepMinutes: bucket.prepMinutes?.toString() ?? '',
        totalCost: bucket.estCost != null ? String(bucket.estCost).replace('.', ',') : '', photoIds: bucket.photoId ? [bucket.photoId] : [], coverId: bucket.photoId,
        expectation: bucket.excitement[uid] != null ? bucket.excitement[uid]! * 2 : null, description: bucket.notes,
      };
    }
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) return { ...emptyForm(categories[0]!), ...(JSON.parse(raw) as Partial<Form>) };
    } catch {
      /* ignorieren */
    }
    return emptyForm(categories[0]!);
  });
  const [step, setStep] = useState(0);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const uploadedHere = useRef<string[]>([]);

  // Entwurf automatisch sichern (nur neue, freie Einträge)
  useEffect(() => {
    if (isNew && !bucket) localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
  }, [form, isNew, bucket]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => ({ ...f, [k]: v }));
  const perServing = useMemo(() => {
    const c = parseNum(form.totalCost);
    return c != null && !Number.isNaN(c) ? costPerServing(c, form.servings) : null;
  }, [form.totalCost, form.servings]);

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files].slice(0, 12 - form.photoIds.length);
    if (list.length < files.length) toast('Maximal 12 Fotos pro Eintrag', 'info');
    setUploading(n => n + list.length);
    for (const file of list) {
      try {
        const { id, done } = await storePhoto(duoId, uid, file);
        uploadedHere.current.push(id);
        done.catch(e => toast(`Foto: ${friendlyError(e)}`, 'error'));
        setForm(f => ({ ...f, photoIds: [...f.photoIds, id], coverId: f.coverId ?? id }));
      } catch (e) {
        toast(friendlyError(e), 'error');
      } finally {
        setUploading(n => n - 1);
      }
    }
    haptic();
  }

  function removePhoto(id: string) {
    setForm(f => ({ ...f, photoIds: f.photoIds.filter(p => p !== id), coverId: f.coverId === id ? f.photoIds.find(p => p !== id) ?? null : f.coverId }));
  }

  function validateStep(i: number): string | null {
    if (i === 0 && !form.title.trim()) return 'Wie heißt das Gericht?';
    if (i === 0 && !/^\d{4}-\d{2}-\d{2}$/.test(form.date)) return 'Bitte ein Datum wählen.';
    if (i === 1) for (const l of form.links) if (!/^https?:\/\//i.test(l)) return 'Links müssen mit https:// beginnen.';
    if (i === 2 && form.prepMinutes && Number.isNaN(parseNum(form.prepMinutes))) return 'Zubereitungszeit bitte in Minuten.';
    if (i === 3 && Number.isNaN(parseNum(form.totalCost))) return 'Kosten bitte als Zahl, z. B. 12,50.';
    return null;
  }

  function next() {
    const err = validateStep(step);
    setError(err);
    if (err) return;
    haptic();
    if (step < STEPS.length - 1) {
      setStep(step + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else save();
  }

  function draft(): EntryDraft {
    const prep = parseNum(form.prepMinutes);
    const cost = parseNum(form.totalCost);
    return {
      title: form.title.trim(),
      date: form.date,
      category: form.category,
      cuisine: form.cuisine,
      origin: form.origin,
      links: form.links.map(l => l.trim()).filter(Boolean),
      description: form.description,
      ingredients: form.ingredients.filter(i => i.name.trim()),
      servings: form.servings,
      steps: form.steps.map(x => x.trim()).filter(Boolean),
      prepMinutes: prep != null && !Number.isNaN(prep) ? Math.round(prep) : null,
      totalCost: cost != null && !Number.isNaN(cost) ? Math.round(cost * 100) / 100 : null,
      difficulty: form.difficulty,
      notes: form.note.trim() ? { [uid]: form.note } : {},
      memories: form.memories,
      improvements: form.improvements,
      photoIds: form.photoIds,
      coverId: form.coverId,
      expectations: form.expectation != null ? { [uid]: form.expectation } : {},
      bucketId: original?.bucketId ?? bucket?.id ?? null,
      viaRoulette: original?.viaRoulette ?? !!viaRoulette,
      archived: original?.archived ?? false,
      demo: original?.demo ?? false,
    };
  }

  function save() {
    // Hochgeladene, aber wieder entfernte Fotos nicht verwaist zurücklassen
    const orphan = uploadedHere.current.filter(id => !form.photoIds.includes(id));
    if (orphan.length) deleteImages(orphan);
    try {
      if (original) {
        updateEntry(original, draft());
        toast('Änderungen gespeichert', 'success');
        navigate(`/entry/${original.id}`, { replace: true });
      } else {
        const id = createEntry(draft(), { bucket });
        localStorage.removeItem(DRAFT_KEY);
        haptic('success');
        navigate(`/entry/${id}?new=1`, { replace: true });
      }
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  function cancel() {
    // Nicht gespeicherte, hier hochgeladene Fotos wieder entfernen
    const keep = new Set(original?.photoIds ?? []);
    const orphan = uploadedHere.current.filter(id => !keep.has(id));
    if (isNew && !bucket) {
      if (form.title || form.photoIds.length) {
        if (!confirm('Entwurf verwerfen?')) return;
      }
      localStorage.removeItem(DRAFT_KEY);
    }
    if (orphan.length) deleteImages(orphan);
    goBack('/');
  }

  async function pasteLink() {
    try {
      const text = await navigator.clipboard.readText();
      const url = extractUrl(text);
      if (!url) return toast('In der Zwischenablage ist kein Link.', 'info');
      addLink(url);
    } catch {
      toast('Kein Zugriff auf die Zwischenablage – bitte manuell einfügen.', 'info');
    }
  }
  function addLink(raw: string) {
    const url = cleanUrl(raw.trim());
    if (!/^https?:\/\//i.test(url)) return toast('Bitte einen Link mit https:// eingeben', 'error');
    setForm(f => ({ ...f, links: [...new Set([...f.links, url])].slice(0, 5), origin: f.origin || detectPlatform(url) }));
  }
  const [linkInput, setLinkInput] = useState('');

  return (
    <div className="page no-nav">
      <TopBar
        back={cancel}
        kicker={isNew ? (bucket ? 'Aus der Bucketlist' : 'Neuer Eintrag') : 'Bearbeiten'}
        title={STEPS[step]}
        right={<button className="icon-btn ghost" onClick={cancel} aria-label="Abbrechen"><X size={22} /></button>}
      />
      <div className="steps-dots" style={{ marginBottom: 22 }}>{STEPS.map((_, i) => <i key={i} className={i <= step ? 'on' : ''} />)}</div>

      <div className="stack-l" key={step} style={{ animation: 'page-in 0.35s var(--ease) both' }}>
        {step === 0 && (
          <>
            <div className="stack-s">
              <div className="grid-3">
                {form.photoIds.map(id => (
                  <div key={id} style={{ position: 'relative' }}>
                    <Cover duoId={duoId} photoId={id} title={form.title || 'Foto'} style={{ aspectRatio: '1', borderRadius: 16 }} />
                    <button className="icon-btn on-photo" style={{ position: 'absolute', top: 6, right: 6, width: 30, height: 30 }} onClick={() => removePhoto(id)} aria-label="Foto entfernen"><X size={15} /></button>
                    <button className={`icon-btn on-photo${form.coverId === id ? ' active' : ''}`} style={{ position: 'absolute', bottom: 6, left: 6, width: 30, height: 30, color: form.coverId === id ? '#ffd27a' : '#fff' }} onClick={() => set('coverId', id)} aria-label="Als Titelbild verwenden">
                      <Star size={15} fill={form.coverId === id ? '#ffd27a' : 'none'} />
                    </button>
                  </div>
                ))}
                {Array.from({ length: uploading }).map((_, i) => (
                  <div key={`u${i}`} className="skeleton" style={{ aspectRatio: '1', display: 'grid', placeItems: 'center' }}><Loader2 size={20} className="spin" /></div>
                ))}
              </div>
              <div className="row">
                <label className="btn outline grow small" style={{ cursor: 'pointer' }}>
                  <Camera size={18} /> Kamera
                  <input type="file" accept="image/*" capture="environment" hidden onChange={e => { void addPhotos(e.target.files); e.target.value = ''; }} />
                </label>
                <label className="btn outline grow small" style={{ cursor: 'pointer' }}>
                  <ImagePlus size={18} /> Mediathek
                  <input type="file" accept="image/*" multiple hidden data-testid="photo-input" onChange={e => { void addPhotos(e.target.files); e.target.value = ''; }} />
                </label>
              </div>
              {form.photoIds.length > 1 && <p className="tiny muted">Tippe auf ★, um das Titelbild festzulegen.</p>}
            </div>
            <label className="field">
              <span>Name des Gerichts</span>
              <input className="input big" value={form.title} maxLength={120} onChange={e => set('title', e.target.value)} placeholder="z. B. Baked Feta Pasta" autoFocus={isNew && !bucket} />
            </label>
            <label className="field">
              <span>Datum</span>
              <input className="input" type="date" value={form.date} max={todayIso(new Date(Date.now() + 86400000 * 365))} onChange={e => set('date', e.target.value)} />
            </label>
          </>
        )}

        {step === 1 && (
          <>
            <div className="field">
              <span>Kategorie</span>
              <div className="chips wrap">
                {categories.map(c => <button key={c} className={`chip accent${form.category === c ? ' on' : ''}`} onClick={() => set('category', c)}>{c}</button>)}
              </div>
            </div>
            <label className="field">
              <span>Länderküche</span>
              <select className="select" value={form.cuisine} onChange={e => set('cuisine', e.target.value)}>
                <option value="">– keine Angabe –</option>
                {CUISINES.map(c => <option key={c}>{c}</option>)}
              </select>
            </label>
            <div className="field">
              <span>Herkunft des Trends</span>
              <div className="chips wrap">
                {ORIGINS.map(o => <button key={o} className={`chip${form.origin === o ? ' on' : ''}`} onClick={() => set('origin', form.origin === o ? '' : o)}>{o}</button>)}
              </div>
            </div>
            <div className="field">
              <span>Links (TikTok, Instagram, YouTube, Rezept)</span>
              {form.links.map(l => (
                <div key={l} className="row card soft" style={{ padding: '8px 12px' }}>
                  <Link2 size={16} /><span className="grow ellipsis small">{l}</span>
                  <span className="pill">{detectPlatform(l)}</span>
                  <button className="icon-btn ghost" style={{ width: 32, height: 32 }} onClick={() => set('links', form.links.filter(x => x !== l))} aria-label="Link entfernen"><X size={16} /></button>
                </div>
              ))}
              {form.links.length < 5 && (
                <div className="input-group">
                  <input className="input" type="url" inputMode="url" value={linkInput} onChange={e => setLinkInput(e.target.value)} placeholder="https://…" onKeyDown={e => { if (e.key === 'Enter' && linkInput) { addLink(linkInput); setLinkInput(''); } }} />
                  {linkInput ? (
                    <button className="btn small" onClick={() => { addLink(linkInput); setLinkInput(''); }}>Hinzufügen</button>
                  ) : (
                    <button className="btn small" onClick={pasteLink} aria-label="Link einfügen"><ClipboardPaste size={16} /></button>
                  )}
                </div>
              )}
            </div>
            <label className="field">
              <span>Beschreibung</span>
              <textarea className="textarea" value={form.description} maxLength={4000} onChange={e => set('description', e.target.value)} placeholder="Was macht den Trend aus?" />
            </label>
          </>
        )}

        {step === 2 && (
          <>
            <div className="row-between">
              <span className="label">Portionen</span>
              <Stepper value={form.servings} min={1} max={50} onChange={v => set('servings', v)} label="Portionen" />
            </div>
            <div className="field">
              <div className="row-between"><span className="label">Zutaten</span><button className="link-btn row" style={{ gap: 4 }} onClick={() => setPasteOpen(true)}><ListPlus size={16} /> Liste einfügen</button></div>
              {form.ingredients.map((ing, i) => (
                <div key={i} className="row" style={{ gap: 6 }}>
                  <input className="input" style={{ width: 76, padding: '13px 10px' }} inputMode="decimal" aria-label="Menge" value={ing.qty ?? ''} placeholder="Menge"
                    onChange={e => { const n = parseNum(e.target.value); const list = [...form.ingredients]; list[i] = { ...ing, qty: n == null || Number.isNaN(n) ? null : n }; set('ingredients', list); }} />
                  <input className="input" style={{ width: 66, padding: '13px 10px' }} aria-label="Einheit" value={ing.unit} placeholder="g" maxLength={16}
                    onChange={e => { const list = [...form.ingredients]; list[i] = { ...ing, unit: e.target.value }; set('ingredients', list); }} />
                  <input className="input grow" aria-label="Zutat" value={ing.name} placeholder="Zutat" maxLength={80}
                    onChange={e => { const list = [...form.ingredients]; list[i] = { ...ing, name: e.target.value }; set('ingredients', list); }} />
                  <button className="icon-btn ghost" style={{ width: 34 }} aria-label="Zutat entfernen" onClick={() => set('ingredients', form.ingredients.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
                </div>
              ))}
              <button className="btn outline small" onClick={() => set('ingredients', [...form.ingredients, { name: '', qty: null, unit: '', price: null }])} disabled={form.ingredients.length >= 80}><Plus size={16} /> Zutat</button>
            </div>
            <div className="field">
              <span>Zubereitung</span>
              {form.steps.map((st, i) => (
                <div key={i} className="row" style={{ alignItems: 'flex-start', gap: 8 }}>
                  <span className="pill accent" style={{ marginTop: 14 }}>{i + 1}</span>
                  <textarea className="textarea grow" style={{ minHeight: 60 }} value={st} maxLength={1000} onChange={e => { const l = [...form.steps]; l[i] = e.target.value; set('steps', l); }} />
                  <button className="icon-btn ghost" style={{ width: 34, marginTop: 8 }} aria-label="Schritt entfernen" onClick={() => set('steps', form.steps.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
                </div>
              ))}
              <button className="btn outline small" onClick={() => set('steps', [...form.steps, ''])} disabled={form.steps.length >= 60}><Plus size={16} /> Schritt</button>
            </div>
            <label className="field">
              <span>Zubereitungszeit</span>
              <div className="input-adorn"><input className="input" inputMode="numeric" value={form.prepMinutes} onChange={e => set('prepMinutes', e.target.value)} placeholder="30" /><span className="adorn">Min.</span></div>
            </label>
            <div className="field">
              <span>Schwierigkeit</span>
              <div className="segmented">
                {[1, 2, 3, 4, 5].map(d => (
                  <button key={d} className={form.difficulty === d ? 'on' : ''} onClick={() => set('difficulty', form.difficulty === d ? null : d)} aria-label={`Schwierigkeit ${d}`}>{'🔥'.repeat(Math.ceil(d / 2))}{d}</button>
                ))}
              </div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <label className="field">
              <span>Tatsächliche Gesamtkosten</span>
              <div className="input-adorn"><input className="input big" inputMode="decimal" value={form.totalCost} onChange={e => set('totalCost', e.target.value)} placeholder="0,00" /><span className="adorn">€</span></div>
            </label>
            <div className="card soft row-between">
              <span className="small muted">Kosten pro Portion ({form.servings} Portionen)</span>
              <strong className="big-num" style={{ fontSize: 22 }}>{formatEuro(perServing)}</strong>
            </div>
            <div className="field">
              <span>Deine Erwartung vorher (optional)</span>
              <div className="slider-row">
                <div className="row-between"><span className="small muted">Was hast du erwartet?</span><strong>{form.expectation != null ? `${form.expectation} / 10` : '–'}</strong></div>
                <input className="range" type="range" min={0} max={10} step={1} value={form.expectation ?? 5} style={{ ['--fill' as string]: `${(form.expectation ?? 5) * 10}%` }} onChange={e => set('expectation', Number(e.target.value))} aria-label="Erwartung" />
                <p className="tiny muted">Wird für das Ranking „Größte Überraschung“ verwendet.</p>
              </div>
            </div>
            <label className="field">
              <span>Gemeinsame Erinnerungen</span>
              <textarea className="textarea" value={form.memories} maxLength={4000} onChange={e => set('memories', e.target.value)} placeholder="Wie war der Abend? Was ist schiefgegangen? 😄" />
            </label>
            <label className="field">
              <span>Deine persönlichen Notizen</span>
              <textarea className="textarea" value={form.note} maxLength={4000} onChange={e => set('note', e.target.value)} placeholder="Nur von dir editierbar" />
            </label>
            <label className="field">
              <span>Verbesserungen fürs nächste Mal</span>
              <textarea className="textarea" value={form.improvements} maxLength={4000} onChange={e => set('improvements', e.target.value)} placeholder="Mehr Knoblauch, kürzer backen …" />
            </label>
          </>
        )}
      </div>

      {error && <div className="error-text mt" role="alert">{error}</div>}
      <div className="row mt-l">
        {step > 0 && <button className="btn outline" onClick={() => setStep(step - 1)}>Zurück</button>}
        <button className="btn primary grow" onClick={next} disabled={uploading > 0}>
          {uploading > 0 ? 'Fotos werden verarbeitet …' : step < STEPS.length - 1 ? 'Weiter' : isNew ? 'Eintrag speichern' : 'Änderungen speichern'}
        </button>
      </div>
      {step < STEPS.length - 1 && form.title.trim() && (
        <button className="btn ghost small block mt-s" onClick={() => { const err = validateStep(0) ?? validateStep(1) ?? validateStep(2) ?? validateStep(3); setError(err); if (!err) save(); }}>
          Jetzt speichern, Rest später ergänzen
        </button>
      )}

      <Sheet open={pasteOpen} onClose={() => setPasteOpen(false)} label="Zutatenliste einfügen">
        <div className="stack">
          <h2>Zutatenliste einfügen</h2>
          <p className="small muted">Eine Zutat pro Zeile, z. B. „200 g Feta“ oder „1/2 TL Salz“. Mengen und Einheiten werden erkannt.</p>
          <textarea className="textarea" style={{ minHeight: 180 }} value={pasteText} onChange={e => setPasteText(e.target.value)} placeholder={'200 g Feta\n400 g Kirschtomaten\n2 EL Olivenöl\nSalz'} />
          <button className="btn primary block" onClick={() => {
            const parsed = pasteText.split(/\r?\n/).map(parseIngredientLine).filter((x): x is NonNullable<typeof x> => !!x).map(p => ({ ...p, price: null }));
            set('ingredients', [...form.ingredients.filter(i => i.name.trim()), ...parsed].slice(0, 80));
            setPasteText('');
            setPasteOpen(false);
            toast(`${parsed.length} Zutaten übernommen`, 'success');
          }}>Übernehmen</button>
        </div>
      </Sheet>
    </div>
  );
}
