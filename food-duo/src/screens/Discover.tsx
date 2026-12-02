// Entdecken: Bucketlist (Wunschliste), Bucket-Formular & -Detail, Link-Import.
import { ArrowRight, CalendarDays, ClipboardPaste, Dices, ExternalLink, Heart, ImagePlus, Link2, ListPlus, Plus, ShoppingCart, Trash2, Wand2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { cleanUrl, detectPlatform, extractUrl, titleHint } from '../core/misc';
import { BUCKET_STATUSES, BUCKET_STATUS_LABEL, CUISINES, type BucketItem, type BucketStatus, type Ingredient } from '../core/model';
import { formatQty, parseIngredientLine, recipeToShopping } from '../core/shopping';
import { formatDate, formatEuro, formatMinutes } from '../core/stats';
import { storePhoto } from '../data/images';
import { addToShopping, deleteBucket, friendlyError, patchBucket, saveBucket, setExcitement } from '../data/repo';
import { useAppState, useMe } from '../data/store';
import { useCategories } from '../app/derived';
import { goBack, navigate, useRoute } from '../app/router';
import { Avatar, Confirm, Cover, Empty, Segmented, Stepper, TopBar, useSwipeBack } from '../ui/components';
import { haptic } from '../ui/feedback';
import { toast } from '../ui/toast';
import { parseNum } from './EntryWizard';

export function DiscoverTabs({ active }: { active: 'bucket' | 'roulette' | 'shopping' }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <Segmented
        value={active}
        onChange={v => navigate(v === 'bucket' ? '/discover' : `/discover/${v}`, { replace: true })}
        options={[
          { value: 'bucket', label: 'Bucketlist' },
          { value: 'roulette', label: <><Dices size={15} /> Roulette</> },
          { value: 'shopping', label: <><ShoppingCart size={15} /> Einkauf</> },
        ]}
      />
    </div>
  );
}

function statusOf(b: BucketItem, entryRevealed: boolean): BucketStatus {
  if (b.entryId) return entryRevealed ? 'rated' : 'tried';
  return b.status;
}

export function BucketScreen() {
  const s = useAppState();
  const { uid, partnerUid } = useMe();
  const [filter, setFilter] = useState<'open' | BucketStatus>('open');
  const revealed = useMemo(() => new Set(s.entries.filter(e => s.duo && e.ratedBy.length >= Math.min(2, s.duo.members.length)).map(e => e.id)), [s.entries, s.duo]);
  const items = useMemo(() => {
    const withStatus = s.bucket.map(b => ({ b, st: statusOf(b, !!b.entryId && revealed.has(b.entryId)) }));
    const filtered = withStatus.filter(x => (filter === 'open' ? x.st !== 'tried' && x.st !== 'rated' : x.st === filter));
    const joy = (b: BucketItem) => (b.excitement[uid] ?? 0) + (partnerUid ? b.excitement[partnerUid] ?? 0 : 0);
    return filtered.sort((x, y) => x.b.priority - y.b.priority || joy(y.b) - joy(x.b) || y.b.createdAt - x.b.createdAt);
  }, [s.bucket, filter, uid, partnerUid, revealed]);

  return (
    <div className="page">
      <TopBar title="Entdecken" kicker="Eure Food-Wunschliste" right={<button className="icon-btn" aria-label="Neuer Wunsch" onClick={() => navigate('/bucket/new')}><Plus size={22} /></button>} />
      <DiscoverTabs active="bucket" />
      <div className="chips" style={{ marginBottom: 14 }}>
        <button className={`chip${filter === 'open' ? ' on' : ''}`} onClick={() => setFilter('open')}>Offen</button>
        {BUCKET_STATUSES.map(st => <button key={st} className={`chip${filter === st ? ' on' : ''}`} onClick={() => setFilter(st)}>{BUCKET_STATUS_LABEL[st]}</button>)}
      </div>
      <button className="card tappable row" style={{ marginBottom: 14, textAlign: 'left', width: '100%', background: 'color-mix(in srgb, var(--olive) 10%, var(--surface))' }} onClick={() => navigate('/bucket/new?paste=1')}>
        <Link2 size={20} color="var(--olive)" />
        <div className="grow"><div style={{ fontWeight: 800 }}>Link von TikTok, Instagram & Co.</div><div className="small muted">Einfügen – Plattform und Titel werden erkannt</div></div>
        <ClipboardPaste size={18} />
      </button>
      {items.length === 0 ? (
        <Empty art="🪣" title={filter === 'open' ? 'Noch keine Food-Wünsche' : 'Hier ist nichts'} text="Sammelt virale Rezepte, die ihr unbedingt ausprobieren wollt." action={<button className="btn primary small" onClick={() => navigate('/bucket/new')}><Plus size={16} /> Wunsch hinzufügen</button>} />
      ) : (
        <div className="stack-s">
          {items.map(({ b, st }) => (
            <button key={b.id} className="card tappable row" style={{ padding: 10, textAlign: 'left', width: '100%' }} onClick={() => navigate(`/bucket/${b.id}`)}>
              <Cover duoId={s.duo?.id} photoId={b.photoId} title={b.title} category={b.category} style={{ width: 72, height: 72, borderRadius: 16, flexShrink: 0 }} />
              <div className="grow">
                <div className="row" style={{ gap: 6 }}>
                  {b.priority === 1 && <span className="pill accent">Top</span>}
                  {b.demo && <span className="pill demo">Demo</span>}
                  <span className="pill">{BUCKET_STATUS_LABEL[st]}</span>
                </div>
                <div style={{ fontWeight: 800, marginTop: 4 }} className="ellipsis">{b.title}</div>
                <div className="tiny muted row" style={{ gap: 8, marginTop: 3 }}>
                  {b.origin && <span>{b.origin}</span>}
                  {b.estCost != null && <span>ca. {formatEuro(b.estCost)}</span>}
                  {b.plannedDate && <span className="row" style={{ gap: 3 }}><CalendarDays size={11} />{formatDate(b.plannedDate, { day: 'numeric', month: 'short' })}</span>}
                </div>
              </div>
              <Joy b={b} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Joy({ b }: { b: BucketItem }) {
  const { uid, partnerUid, member, partner } = useMe();
  return (
    <div className="stack-s" style={{ alignItems: 'flex-end', gap: 2 }}>
      {[{ u: uid, m: member }, { u: partnerUid, m: partner }].filter(x => x.u && b.excitement[x.u] != null).map(x => (
        <span key={x.u} className="tiny row" style={{ gap: 3, color: x.m?.accent }} title={`Vorfreude ${x.m?.displayName}`}>
          <Heart size={11} fill="currentColor" /> {b.excitement[x.u!]}
        </span>
      ))}
    </div>
  );
}

// ───────────── Formular ─────────────
export function BucketForm({ editId }: { editId?: string }) {
  const s = useAppState();
  const { uid } = useMe();
  const categories = useCategories();
  const { query } = useRoute();
  const original = editId ? s.bucket.find(b => b.id === editId) : undefined;
  const [title, setTitle] = useState(original?.title ?? '');
  const [photoId, setPhotoId] = useState<string | null>(original?.photoId ?? null);
  const [socialUrl, setSocialUrl] = useState(original?.socialUrl ?? '');
  const [recipeUrl, setRecipeUrl] = useState(original?.recipeUrl ?? '');
  const [estCost, setEstCost] = useState(original?.estCost != null ? String(original.estCost).replace('.', ',') : '');
  const [prep, setPrep] = useState(original?.prepMinutes?.toString() ?? '');
  const [servings, setServings] = useState(original?.servings ?? 2);
  const [ingredients, setIngredients] = useState<Ingredient[]>(original?.ingredients ?? []);
  const [ingText, setIngText] = useState('');
  const [priority, setPriority] = useState(original?.priority ?? 2);
  const [category, setCategory] = useState(original?.category ?? categories[0]!);
  const [cuisine, setCuisine] = useState(original?.cuisine ?? '');
  const [origin, setOrigin] = useState(original?.origin ?? '');
  const [joy, setJoy] = useState<number>(original?.excitement[uid] ?? 3);
  const [plannedDate, setPlannedDate] = useState(original?.plannedDate ?? '');
  const [status, setStatus] = useState<BucketStatus>(original?.status ?? 'discovered');
  const [notes, setNotes] = useState(original?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function applyShared(text: string) {
    const url = extractUrl(text);
    if (!url) return toast('Kein Link gefunden.', 'info');
    const clean = cleanUrl(url);
    const platform = detectPlatform(clean);
    if (platform === 'Blog / Website') setRecipeUrl(clean);
    else setSocialUrl(clean);
    setOrigin(o => o || platform);
    const hint = titleHint(text, url);
    if (hint && !title) setTitle(hint);
    toast(`${platform} erkannt${hint ? ' – Titel vorgeschlagen' : ''}`, 'success');
  }

  // Geteilte Links (Share-Target / Kurzbefehl / Deep Link)
  useEffect(() => {
    const shared = [query.get('title'), query.get('text'), query.get('url')].filter(Boolean).join(' ');
    if (shared) applyShared(shared);
    else if (query.get('paste') === '1') void paste();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function paste() {
    try {
      applyShared(await navigator.clipboard.readText());
    } catch {
      toast('Zwischenablage nicht verfügbar – bitte den Link unten einfügen.', 'info');
    }
  }

  async function pickPhoto(file: File | undefined) {
    if (!file || !s.duo) return;
    setBusy(true);
    try {
      const { id, done } = await storePhoto(s.duo.id, uid, file);
      done.catch(e => toast(friendlyError(e), 'error'));
      setPhotoId(id);
    } catch (e) {
      toast(friendlyError(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  function save() {
    setError(null);
    const cost = parseNum(estCost);
    const minutes = parseNum(prep);
    if (Number.isNaN(cost) || Number.isNaN(minutes)) return setError('Kosten und Zeit bitte als Zahl.');
    try {
      const id = saveBucket(
        {
          title, photoId, socialUrl: socialUrl.trim() || null, recipeUrl: recipeUrl.trim() || null, estCost: cost, prepMinutes: minutes != null ? Math.round(minutes) : null,
          servings, ingredients, priority, category, cuisine, origin, excitement: { [uid]: joy }, plannedDate: plannedDate || null,
          status: plannedDate && status === 'discovered' ? 'planned' : status, entryId: original?.entryId ?? null, notes, demo: original?.demo ?? false,
        },
        original,
      );
      haptic('success');
      navigate(`/bucket/${id}`, { replace: true });
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  return (
    <div className="page no-nav">
      <TopBar back={() => goBack('/discover')} kicker="Bucketlist" title={original ? 'Bearbeiten' : 'Neuer Food-Wunsch'} />
      <div className="stack-l">
        <button className="btn outline block" onClick={paste}><ClipboardPaste size={18} /> Geteilten Link einfügen</button>
        <label style={{ cursor: 'pointer' }}>
          <Cover duoId={s.duo?.id} photoId={photoId} title={title || 'Foto'} category={category} style={{ height: 180, borderRadius: 24 }}>
            <span className="pill glass" style={{ position: 'absolute', bottom: 12, right: 12, background: 'rgba(0,0,0,0.4)' }}><ImagePlus size={14} /> {busy ? 'Lädt …' : photoId ? 'Foto ändern' : 'Foto (z. B. Screenshot)'}</span>
          </Cover>
          <input type="file" accept="image/*" hidden onChange={e => pickPhoto(e.target.files?.[0])} />
        </label>
        <label className="field"><span>Name</span><input className="input big" value={title} maxLength={120} onChange={e => setTitle(e.target.value)} placeholder="z. B. Cloud Bread" /></label>
        <label className="field"><span>Social-Media-Link</span><input className="input" type="url" inputMode="url" value={socialUrl} onChange={e => { setSocialUrl(e.target.value); if (!origin && e.target.value.startsWith('http')) setOrigin(detectPlatform(e.target.value)); }} placeholder="https://www.tiktok.com/…" /></label>
        <label className="field"><span>Rezeptlink</span><input className="input" type="url" inputMode="url" value={recipeUrl} onChange={e => setRecipeUrl(e.target.value)} placeholder="https://…" /></label>
        <div className="field">
          <span>Kategorie</span>
          <div className="chips wrap">{categories.map(c => <button key={c} className={`chip accent${category === c ? ' on' : ''}`} onClick={() => setCategory(c)}>{c}</button>)}</div>
        </div>
        <label className="field"><span>Länderküche</span>
          <select className="select" value={cuisine} onChange={e => setCuisine(e.target.value)}><option value="">– keine Angabe –</option>{CUISINES.map(c => <option key={c}>{c}</option>)}</select>
        </label>
        <div className="grid-2">
          <label className="field"><span>Geschätzte Kosten</span><div className="input-adorn"><input className="input" inputMode="decimal" value={estCost} onChange={e => setEstCost(e.target.value)} placeholder="0,00" /><span className="adorn">€</span></div></label>
          <label className="field"><span>Zeit</span><div className="input-adorn"><input className="input" inputMode="numeric" value={prep} onChange={e => setPrep(e.target.value)} placeholder="30" /><span className="adorn">Min.</span></div></label>
        </div>
        <div className="field">
          <span>Priorität</span>
          <Segmented value={String(priority)} onChange={v => setPriority(Number(v))} options={[{ value: '1', label: 'Hoch' }, { value: '2', label: 'Mittel' }, { value: '3', label: 'Irgendwann' }]} />
        </div>
        <div className="field">
          <span>Deine Vorfreude</span>
          <div className="row" style={{ gap: 6 }}>
            {[1, 2, 3, 4, 5].map(n => (
              <button key={n} className="icon-btn ghost" aria-label={`Vorfreude ${n}`} onClick={() => { haptic(); setJoy(n === joy ? 0 : n); }}>
                <Heart size={28} fill={n <= joy ? 'var(--terracotta)' : 'none'} color={n <= joy ? 'var(--terracotta)' : 'var(--muted)'} />
              </button>
            ))}
          </div>
        </div>
        <div className="grid-2">
          <label className="field"><span>Geplant am</span><input className="input" type="date" value={plannedDate} onChange={e => setPlannedDate(e.target.value)} /></label>
          <label className="field"><span>Status</span>
            <select className="select" value={status} onChange={e => setStatus(e.target.value as BucketStatus)}>
              {(['discovered', 'planned', 'bought'] as const).map(st => <option key={st} value={st}>{BUCKET_STATUS_LABEL[st]}</option>)}
            </select>
          </label>
        </div>
        <div className="field">
          <div className="row-between"><span className="label">Zutaten</span><Stepper value={servings} min={1} max={50} onChange={setServings} label="Portionen" /></div>
          {ingredients.map((i, k) => (
            <div key={k} className="row card soft" style={{ padding: '8px 12px' }}>
              <span className="grow small">{i.name}</span><span className="small muted">{formatQty(i.qty, i.unit)}</span>
              <button className="icon-btn ghost" style={{ width: 30, height: 30 }} aria-label="Entfernen" onClick={() => setIngredients(ingredients.filter((_, j) => j !== k))}><X size={14} /></button>
            </div>
          ))}
          <textarea className="textarea" style={{ minHeight: 70 }} value={ingText} onChange={e => setIngText(e.target.value)} placeholder={'Zutaten einfügen, eine pro Zeile:\n200 g Feta'} />
          {ingText.trim() && (
            <button className="btn small outline" onClick={() => { const add = ingText.split(/\r?\n/).map(parseIngredientLine).filter((x): x is NonNullable<typeof x> => !!x).map(x => ({ ...x, price: null })); setIngredients([...ingredients, ...add].slice(0, 80)); setIngText(''); }}>
              <ListPlus size={16} /> Übernehmen
            </button>
          )}
        </div>
        <label className="field"><span>Notizen</span><textarea className="textarea" value={notes} maxLength={4000} onChange={e => setNotes(e.target.value)} placeholder="Warum wollt ihr das probieren?" /></label>
        {error && <div className="error-text" role="alert">{error}</div>}
        <button className="btn primary block" onClick={save} disabled={busy || !title.trim()}>Speichern</button>
      </div>
    </div>
  );
}

// ───────────── Detail ─────────────
export function BucketDetail({ id }: { id: string }) {
  const s = useAppState();
  const { uid, member, partner, partnerUid } = useMe();
  const b = s.bucket.find(x => x.id === id);
  const [confirm, setConfirm] = useState(false);
  useSwipeBack(() => goBack('/discover'));
  if (!b) return <div className="page no-nav"><Empty art="🔍" title="Wunsch nicht gefunden" action={<button className="btn" onClick={() => navigate('/discover', { replace: true })}>Zur Bucketlist</button>} /></div>;
  const entry = b.entryId ? s.entries.find(e => e.id === b.entryId) : undefined;

  return (
    <div className="page no-nav">
      <TopBar back="/discover" kicker="Bucketlist" title={b.title} right={<button className="icon-btn" aria-label="Bearbeiten" onClick={() => navigate(`/bucket/${b.id}/edit`)}><Wand2 size={18} /></button>} />
      <div className="stack-l">
        <Cover duoId={s.duo?.id} photoId={b.photoId} title={b.title} category={b.category} variant="full" style={{ height: 260, borderRadius: 28, boxShadow: 'var(--shadow-2)' }} />
        <div className="row wrap" style={{ gap: 6 }}>
          {b.demo && <span className="pill demo">Demo</span>}
          <span className="pill accent">{b.category}</span>
          {b.cuisine && <span className="pill olive">{b.cuisine}</span>}
          {b.origin && <span className="pill">{b.origin}</span>}
          <span className="pill">Priorität {['', 'hoch', 'mittel', 'niedrig'][b.priority]}</span>
        </div>

        {entry ? (
          <button className="card tappable row" onClick={() => navigate(`/entry/${entry.id}`)} style={{ textAlign: 'left', background: 'color-mix(in srgb, var(--olive) 14%, var(--surface))' }}>
            <span style={{ fontSize: 26 }}>✅</span><div className="grow"><strong>Ausprobiert!</strong><div className="small muted">Zum Food-Eintrag</div></div><ArrowRight size={16} />
          </button>
        ) : (
          <button className="btn primary block" onClick={() => navigate(`/new?fromBucket=${b.id}`)}><Wand2 size={18} /> Ausprobiert → Eintrag anlegen</button>
        )}

        {!entry && (
          <div className="field">
            <span>Status</span>
            <div className="chips wrap">
              {(['discovered', 'planned', 'bought'] as const).map(st => (
                <button key={st} className={`chip${b.status === st ? ' on' : ''}`} onClick={() => { haptic(); patchBucket(b.id, { status: st }); }}>{BUCKET_STATUS_LABEL[st]}</button>
              ))}
            </div>
          </div>
        )}

        <div className="grid-3">
          <div className="card soft center stack-s" style={{ padding: 12 }}><strong>{b.estCost != null ? formatEuro(b.estCost) : '–'}</strong><span className="tiny muted">geschätzt</span></div>
          <div className="card soft center stack-s" style={{ padding: 12 }}><strong>{formatMinutes(b.prepMinutes)}</strong><span className="tiny muted">Zeit</span></div>
          <div className="card soft center stack-s" style={{ padding: 12 }}><strong>{b.plannedDate ? formatDate(b.plannedDate, { day: 'numeric', month: 'short' }) : '–'}</strong><span className="tiny muted">geplant</span></div>
        </div>

        <div className="card stack">
          <h3>Vorfreude</h3>
          {[{ u: uid, m: member, mine: true }, { u: partnerUid, m: partner, mine: false }].filter(x => x.u).map(x => (
            <div key={x.u} className="row">
              <Avatar member={x.m} size={32} />
              <span className="grow small" style={{ fontWeight: 700 }}>{x.m?.displayName}</span>
              <div className="row" style={{ gap: 2 }}>
                {[1, 2, 3, 4, 5].map(n => (
                  <button key={n} disabled={!x.mine} className="icon-btn ghost" style={{ width: 32, height: 32 }} aria-label={`Vorfreude ${n}`} onClick={() => { haptic(); setExcitement(b.id, n); }}>
                    <Heart size={20} fill={n <= (b.excitement[x.u!] ?? 0) ? x.m?.accent ?? 'var(--terracotta)' : 'none'} color={x.m?.accent ?? 'var(--muted)'} />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {(b.socialUrl || b.recipeUrl) && (
          <div className="stack-s">
            {[b.socialUrl, b.recipeUrl].filter((u): u is string => !!u).map(u => (
              <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="card tappable row" style={{ textDecoration: 'none', color: 'inherit', padding: 12 }}>
                <ExternalLink size={18} /><span className="grow ellipsis small">{u.replace(/^https?:\/\/(www\.)?/, '')}</span><span className="pill">{detectPlatform(u)}</span>
              </a>
            ))}
          </div>
        )}

        {b.ingredients.length > 0 && (
          <div className="card stack-s">
            <div className="row-between"><h3>Zutaten</h3><span className="small muted">{b.servings} Portionen</span></div>
            {b.ingredients.map((i, k) => <div key={k} className="row-between small"><span>{i.name}</span><strong>{formatQty(i.qty, i.unit)}</strong></div>)}
            <button className="btn olive small mt-s" onClick={async () => {
              try {
                const n = await addToShopping(recipeToShopping({ id: b.id, title: b.title, ingredients: b.ingredients, servings: b.servings, totalCost: b.estCost }, b.servings));
                if (b.status === 'discovered') patchBucket(b.id, { status: 'planned' });
                toast(`${n} Positionen auf der Einkaufsliste`, 'success');
              } catch (e) {
                toast(friendlyError(e), 'error');
              }
            }}><ShoppingCart size={16} /> Auf die Einkaufsliste</button>
          </div>
        )}
        {b.notes && <div className="card"><p style={{ whiteSpace: 'pre-wrap' }}>{b.notes}</p></div>}
        <button className="btn danger block" onClick={() => setConfirm(true)}><Trash2 size={16} /> Aus der Bucketlist löschen</button>
      </div>
      <Confirm open={confirm} onClose={() => setConfirm(false)} danger title="Wunsch löschen?" confirmLabel="Löschen" onConfirm={() => { deleteBucket(b); navigate('/discover', { replace: true }); }} />
    </div>
  );
}
