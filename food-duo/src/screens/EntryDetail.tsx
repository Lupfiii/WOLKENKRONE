// Detailseite eines Gerichts mit Galerie, Bewertungen, Rezept, Kosten und Erinnerungen.
import {
  Archive, ArchiveRestore, ChefHat, ChevronLeft, Clock, Coins, Copy, Edit3, ExternalLink, Eye, Heart, Hourglass, Lock, MoreHorizontal, Share2, ShoppingCart, Sparkles, Trash2, Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { detectPlatform } from '../core/misc';
import { bestAgreement, compareRatings, formatScore, scoreTier } from '../core/scoring';
import { formatDate, formatEuro, formatMinutes, type Scored } from '../core/stats';
import { formatQty, recipeToShopping, scaleQty } from '../core/shopping';
import { imageAsBlob } from '../data/images';
import { addToShopping, deleteEntry, duplicateEntry, friendlyError, patchEntry, revealIfReady, setVerdict, toggleFavorite } from '../data/repo';
import { useAppState, useMe } from '../data/store';
import { useCriteria, useScored } from '../app/derived';
import { goBack, navigate } from '../app/router';
import { renderCard, shareOrDownload } from '../ui/canvasCards';
import { Avatar, Confirm, Cover, Empty, ScoreRing, Sheet, Stepper, Switch, useSwipeBack } from '../ui/components';
import { haptic } from '../ui/feedback';
import { toast } from '../ui/toast';
import { useRevealSeen } from './shared';

export function EntryDetail({ id, isNew }: { id: string; isNew?: boolean }) {
  const s = useAppState();
  const { uid, member, partner, partnerUid } = useMe();
  const { all } = useScored();
  const criteria = useCriteria();
  const sc = all.find(x => x.entry.id === id);
  const seen = useRevealSeen(uid);
  const [menu, setMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [servings, setServings] = useState(sc?.entry.servings ?? 2);
  const [slide, setSlide] = useState(0);
  const gallery = useRef<HTMLDivElement>(null);
  useSwipeBack(() => goBack('/library'));

  useEffect(() => {
    if (sc) setServings(sc.entry.servings);
  }, [sc?.entry.servings]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (sc?.result.state === 'revealPending') revealIfReady();
  }, [sc?.result.state]);

  if (!sc) {
    return (
      <div className="page no-nav">
        <Empty art="🔍" title="Eintrag nicht gefunden" text={s.synced.entries ? 'Vielleicht wurde er gelöscht.' : 'Wird geladen …'} action={<button className="btn" onClick={() => navigate('/library', { replace: true })}>Zur Bibliothek</button>} />
      </div>
    );
  }
  const e = sc.entry;
  const photos = e.coverId ? [e.coverId, ...e.photoIds.filter(p => p !== e.coverId)] : e.photoIds;
  const fav = e.favoriteBy.includes(uid);
  const factor = servings / e.servings;

  async function addShopping() {
    try {
      const n = await addToShopping(recipeToShopping(e, servings));
      haptic('success');
      toast(`${n} Positionen auf der Einkaufsliste`, 'success');
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  }

  return (
    <div className="page flush no-nav">
      <div className="hero">
        {photos.length ? (
          <div className="gallery" ref={gallery} style={{ height: '100%' }} onScroll={ev => setSlide(Math.round(ev.currentTarget.scrollLeft / ev.currentTarget.clientWidth))}>
            {photos.map(p => <Cover key={p} duoId={s.duo?.id} photoId={p} title={e.title} variant="full" style={{ height: '100%' }} />)}
          </div>
        ) : (
          <Cover duoId={s.duo?.id} photoId={null} title={e.title} category={e.category} style={{ height: '100%' }} />
        )}
        {photos.length > 1 && <div className="gallery-dots">{photos.map((p, i) => <i key={p} className={i === slide ? 'on' : ''} />)}</div>}
        <div className="hero-bar">
          <button className="icon-btn on-photo" onClick={() => goBack('/library')} aria-label="Zurück"><ChevronLeft size={22} /></button>
          <div className="row" style={{ gap: 8 }}>
            <button className="icon-btn on-photo" aria-label={fav ? 'Favorit entfernen' : 'Als Favorit markieren'} onClick={() => { haptic(); toggleFavorite(e); }}>
              <Heart size={20} fill={fav ? '#ff8a6b' : 'none'} color={fav ? '#ff8a6b' : '#fff'} />
            </button>
            <button className="icon-btn on-photo" aria-label="Teilen" onClick={() => setShareOpen(true)}><Share2 size={19} /></button>
            <button className="icon-btn on-photo" aria-label="Mehr" onClick={() => setMenu(true)}><MoreHorizontal size={20} /></button>
          </div>
        </div>
      </div>

      <div className="sheet-body stack-l" style={{ paddingBottom: 'calc(var(--safe-bottom) + 40px)' }}>
        <div className="stack-s">
          <div className="row wrap" style={{ gap: 6 }}>
            {e.demo && <span className="pill demo">Demo</span>}
            {e.archived && <span className="pill">Archiviert</span>}
            <span className="pill accent">{e.category}</span>
            {e.cuisine && <span className="pill olive">{e.cuisine}</span>}
            {e.origin && <span className="pill">{e.origin}</span>}
          </div>
          <h1>{e.title}</h1>
          <div className="small muted">{formatDate(e.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
        </div>

        <div className="grid-3">
          <Fact icon={<Clock size={18} />} label="Zeit" value={formatMinutes(e.prepMinutes)} />
          <Fact icon={<Coins size={18} />} label="pro Portion" value={formatEuro(sc.costPerServing)} />
          <Fact icon={<ChefHat size={18} />} label="Schwierigkeit" value={e.difficulty ? `${e.difficulty}/5` : '–'} />
        </div>

        <RatingSection sc={sc} isNew={isNew} seen={seen.has(e.id)} />

        {e.links.length > 0 && (
          <section className="stack-s">
            <h3>Trend-Quelle</h3>
            {e.links.map(l => (
              <a key={l} href={l} target="_blank" rel="noopener noreferrer" className="card tappable row" style={{ textDecoration: 'none', color: 'inherit', padding: 12 }}>
                <ExternalLink size={18} />
                <span className="grow ellipsis small">{l.replace(/^https?:\/\/(www\.)?/, '')}</span>
                <span className="pill">{detectPlatform(l)}</span>
              </a>
            ))}
          </section>
        )}

        {e.description && (
          <section className="stack-s"><h3>Beschreibung</h3><p style={{ whiteSpace: 'pre-wrap' }}>{e.description}</p></section>
        )}

        {(e.ingredients.length > 0 || e.steps.length > 0) && (
          <section className="stack">
            <div className="row-between">
              <h3>Rezept</h3>
              <Stepper value={servings} min={1} max={50} onChange={setServings} label="Portionen" />
            </div>
            {e.ingredients.length > 0 && (
              <div className="card" style={{ padding: '4px 16px' }}>
                {e.ingredients.map((i, k) => (
                  <div key={k} className="list-row" style={{ minHeight: 46, padding: '10px 0' }}>
                    <span className="grow">{i.name}</span>
                    <strong className="small" style={{ fontVariantNumeric: 'tabular-nums' }}>{formatQty(scaleQty(i.qty, factor), i.unit)}</strong>
                  </div>
                ))}
              </div>
            )}
            {e.ingredients.length > 0 && (
              <button className="btn olive block" onClick={addShopping}><ShoppingCart size={18} /> Für {servings} Portionen auf die Einkaufsliste</button>
            )}
            {e.steps.length > 0 && (
              <ol className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {e.steps.map((st, k) => (
                  <li key={k} className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
                    <span className="pill accent" style={{ minWidth: 30, justifyContent: 'center' }}>{k + 1}</span>
                    <p style={{ whiteSpace: 'pre-wrap', paddingTop: 2 }}>{st}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        <section className="grid-2">
          <div className="card soft stack-s"><div className="kicker">Gesamtkosten</div><div className="big-num" style={{ fontSize: 26 }}>{formatEuro(e.totalCost)}</div><div className="tiny muted">{e.servings} Portionen</div></div>
          <div className="card soft stack-s"><div className="kicker">Pro Portion</div><div className="big-num" style={{ fontSize: 26 }}>{formatEuro(sc.costPerServing)}</div><div className="tiny muted">automatisch berechnet</div></div>
        </section>

        {(e.memories || Object.keys(e.notes).length > 0 || e.improvements) && (
          <section className="stack">
            {e.memories && (
              <div className="card stack-s" style={{ background: 'color-mix(in srgb, var(--orange) 10%, var(--surface))' }}>
                <div className="row"><Sparkles size={18} color="var(--orange)" /><h3>Gemeinsame Erinnerungen</h3></div>
                <p style={{ whiteSpace: 'pre-wrap' }}>{e.memories}</p>
              </div>
            )}
            {[uid, partnerUid].filter((u): u is string => !!u && !!e.notes[u]).map(u => (
              <div key={u} className="card stack-s">
                <div className="row"><Avatar member={u === uid ? member : partner} size={28} /><strong>Notizen von {(u === uid ? member : partner)?.displayName ?? '…'}</strong></div>
                <p style={{ whiteSpace: 'pre-wrap' }}>{e.notes[u]}</p>
              </div>
            ))}
            {e.improvements && (
              <div className="card stack-s"><h3>Nächstes Mal besser</h3><p style={{ whiteSpace: 'pre-wrap' }}>{e.improvements}</p></div>
            )}
          </section>
        )}
        <p className="tiny muted center">Angelegt von {s.members.find(m => m.uid === e.createdBy)?.displayName ?? 'einem Mitglied'} · {criteria.length} Bewertungskategorien</p>
      </div>

      <Sheet open={menu} onClose={() => setMenu(false)} label="Aktionen">
        <div className="stack-s">
          <MenuItem icon={<Edit3 size={18} />} label="Bearbeiten" onClick={() => { setMenu(false); navigate(`/entry/${e.id}/edit`); }} />
          <MenuItem icon={<Copy size={18} />} label="Duplizieren (nochmal kochen)" onClick={() => { setMenu(false); const nid = duplicateEntry(e); toast('Kopie angelegt', 'success'); navigate(`/entry/${nid}`, { replace: true }); }} />
          <MenuItem icon={e.archived ? <ArchiveRestore size={18} /> : <Archive size={18} />} label={e.archived ? 'Aus dem Archiv holen' : 'Archivieren'} onClick={() => { setMenu(false); patchEntry(e.id, { archived: !e.archived }); toast(e.archived ? 'Wiederhergestellt' : 'Archiviert – in der Bibliothek unter „Archiv“', 'success'); }} />
          <MenuItem icon={<Share2 size={18} />} label="Bewertungskarte teilen" onClick={() => { setMenu(false); setShareOpen(true); }} />
          <MenuItem icon={<Trash2 size={18} />} label="Löschen" danger onClick={() => { setMenu(false); setConfirmDelete(true); }} />
        </div>
      </Sheet>
      <Confirm open={confirmDelete} onClose={() => setConfirmDelete(false)} danger title="Eintrag löschen?" text="Der Eintrag, beide Bewertungen und nicht anderweitig genutzte Fotos werden endgültig gelöscht." confirmLabel="Endgültig löschen"
        onConfirm={() => { deleteEntry(e); toast('Gelöscht', 'success'); navigate('/library', { replace: true }); }} />
      <ShareSheet open={shareOpen} onClose={() => setShareOpen(false)} sc={sc} />
    </div>
  );
}

function Fact({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="card soft stack-s" style={{ padding: 12, alignItems: 'center', textAlign: 'center' }}>
      <span className="muted">{icon}</span>
      <strong style={{ fontSize: 15 }}>{value}</strong>
      <span className="tiny muted">{label}</span>
    </div>
  );
}

function MenuItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button className="list-row tappable" style={{ width: '100%', textAlign: 'left', color: danger ? 'var(--danger)' : undefined }} onClick={onClick}>
      <span className="ico" style={{ color: danger ? 'var(--danger)' : undefined }}>{icon}</span>
      <span style={{ fontWeight: 700 }}>{label}</span>
    </button>
  );
}

// ───────────── Bewertungsbereich ─────────────
function RatingSection({ sc, isNew, seen }: { sc: Scored; isNew?: boolean; seen: boolean }) {
  const { uid, member, partner, partnerUid } = useMe();
  const criteria = useCriteria();
  const st = sc.result.state;
  const id = sc.entry.id;
  const partnerName = partner?.displayName ?? 'Dein Partner';

  if (st === 'unrated' || st === 'needMine') {
    return (
      <section className="card stack" style={{ background: 'color-mix(in srgb, var(--terracotta) 9%, var(--surface))' }}>
        <div className="row">
          <span style={{ fontSize: 30 }}>{st === 'needMine' ? '👀' : '🍽️'}</span>
          <div className="grow">
            <h3>{st === 'needMine' ? `${partnerName} hat schon bewertet` : isNew ? 'Gespeichert! Wie war’s?' : 'Noch nicht bewertet'}</h3>
            <p className="small muted">{st === 'needMine' ? 'Die Punkte bleiben verborgen, bis du auch bewertet hast.' : 'Bewerte unabhängig – dein Partner sieht deine Punkte erst nach der eigenen Abgabe.'}</p>
          </div>
        </div>
        <button className="btn primary block" onClick={() => navigate(`/entry/${id}/rate`)}><Lock size={17} /> Jetzt blind bewerten</button>
      </section>
    );
  }
  if (st === 'waitingPartner' || st === 'revealPending' || st === 'solo') {
    const mine = sc.result.personal[uid];
    return (
      <section className="card stack">
        <div className="row">
          <ScoreRing value={mine ?? null} size={84} stroke={8} />
          <div className="grow">
            <div className="kicker">Deine Bewertung</div>
            <h3>{mine != null ? scoreTier(mine).label : '–'}</h3>
            <p className="small muted row" style={{ gap: 6, marginTop: 4 }}>
              {st === 'solo' ? <><Users size={14} /> Lade deinen Partner ein, um gemeinsam zu bewerten.</> : st === 'waitingPartner' ? <><Hourglass size={14} /> Warte auf {partnerName} – dann wird enthüllt.</> : <><Eye size={14} /> Beide fertig – Enthüllung wird freigeschaltet …</>}
            </p>
          </div>
        </div>
        {st !== 'revealPending' && <button className="btn outline small" onClick={() => navigate(`/entry/${id}/rate`)}><Edit3 size={15} /> Bewertung anpassen</button>}
      </section>
    );
  }
  // enthüllt
  if (!seen) {
    return (
      <section className="card stack center" style={{ background: 'linear-gradient(135deg, color-mix(in srgb, var(--orange) 22%, var(--surface)), var(--surface))' }}>
        <div style={{ fontSize: 44 }}>🎁</div>
        <h3>Die Enthüllung wartet!</h3>
        <p className="small muted">Ihr habt beide bewertet. Seht gemeinsam, wer wie abgestimmt hat.</p>
        <button className="btn primary block" onClick={() => navigate(`/entry/${id}/reveal`)}>Enthüllen ✨</button>
      </section>
    );
  }
  return <ResultsBlock sc={sc} criteria={criteria} uid={uid} partnerUid={partnerUid!} me={member} partner={partner} />;
}

export function ResultsBlock({ sc, criteria, uid, partnerUid, me, partner, animate = false }: {
  sc: Scored; criteria: ReturnType<typeof useCriteria>; uid: string; partnerUid: string; me: ReturnType<typeof useMe>['member']; partner: ReturnType<typeof useMe>['partner']; animate?: boolean;
}) {
  const rows = useMemo(() => compareRatings(sc.result.mine?.scores ?? {}, sc.result.partner?.scores ?? {}, criteria), [sc, criteria]);
  const best = bestAgreement(rows);
  const tier = sc.result.duo != null ? scoreTier(sc.result.duo) : null;
  const [verdict, setVerdictText] = useState(sc.result.mine?.verdict ?? '');
  const [editing, setEditing] = useState(false);
  const d = (n: number) => (animate ? `fade-up delay-${Math.min(6, n)}` : '');
  return (
    <section className="stack">
      <div className={`card stack center ${d(0)}`} style={{ alignItems: 'center' }}>
        <div className="kicker">Gemeinsame Bewertung</div>
        <ScoreRing value={sc.result.duo} size={150} stroke={12} ms={animate ? 1800 : 900} />
        {tier && <div className="display" style={{ fontSize: 22, color: tier.color }}>{tier.emoji} {tier.label}</div>}
        <div className="row" style={{ gap: 18, marginTop: 4 }}>
          {[{ m: me, v: sc.result.personal[uid] }, { m: partner, v: sc.result.personal[partnerUid] }].map((p, i) => (
            <div key={i} className="stack-s" style={{ alignItems: 'center' }}>
              <Avatar member={p.m} size={40} />
              <strong className="big-num" style={{ fontSize: 22 }}>{formatScore(p.v)}</strong>
              <span className="tiny muted">{p.m?.displayName}</span>
            </div>
          ))}
        </div>
      </div>
      <div className={`card stack ${d(2)}`}>
        <h3>Im Vergleich</h3>
        {rows.filter(r => r.a != null || r.b != null).map(r => (
          <div key={r.criterion.id} className="stack-s" style={{ padding: 8, margin: '0 -8px', borderRadius: 14, background: best?.criterion.id === r.criterion.id ? 'color-mix(in srgb, var(--olive) 14%, transparent)' : undefined }}>
            <div className="row-between small">
              <strong>{r.criterion.emoji} {r.criterion.label}</strong>
              <span className="muted">{best?.criterion.id === r.criterion.id ? '🤝 größte Übereinstimmung' : r.diff != null && r.diff >= 3 ? `Δ ${formatScore(r.diff)}` : ''}</span>
            </div>
            {[{ v: r.a, c: me?.accent ?? 'var(--terracotta)' }, { v: r.b, c: partner?.accent ?? 'var(--olive)' }].map((x, i) => (
              <div key={i} className="row" style={{ gap: 8 }}>
                <div className="bar grow"><i style={{ width: `${(x.v ?? 0) * 10}%`, background: x.c, animationDelay: animate ? `${0.9 + i * 0.15}s` : undefined }} /></div>
                <span className="tiny" style={{ width: 28, textAlign: 'right', fontWeight: 800 }}>{x.v ?? '–'}</span>
              </div>
            ))}
          </div>
        ))}
        <div className="row tiny muted" style={{ gap: 12 }}>
          <span className="row" style={{ gap: 4 }}><i className="dot" style={{ background: me?.accent }} />{me?.displayName}</span>
          <span className="row" style={{ gap: 4 }}><i className="dot" style={{ background: partner?.accent }} />{partner?.displayName}</span>
        </div>
      </div>
      <div className={`card stack ${d(4)}`}>
        <h3>Persönliches Fazit</h3>
        {[{ m: partner, v: sc.result.partner?.verdict }].filter(x => x.v).map((x, i) => (
          <div key={i} className="row" style={{ alignItems: 'flex-start' }}><Avatar member={x.m} size={30} /><p className="grow" style={{ whiteSpace: 'pre-wrap' }}>„{x.v}“</p></div>
        ))}
        {editing || !sc.result.mine?.verdict ? (
          <div className="stack-s">
            <textarea className="textarea" value={verdict} maxLength={600} onChange={e => setVerdictText(e.target.value)} placeholder="Dein Fazit in einem Satz …" />
            <button className="btn small" disabled={verdict === (sc.result.mine?.verdict ?? '')} onClick={() => { setVerdict(sc.entry.id, verdict); setEditing(false); toast('Fazit gespeichert', 'success'); }}>Fazit speichern</button>
          </div>
        ) : (
          <button className="row" style={{ alignItems: 'flex-start', textAlign: 'left' }} onClick={() => setEditing(true)}>
            <Avatar member={me} size={30} /><p className="grow" style={{ whiteSpace: 'pre-wrap' }}>„{sc.result.mine.verdict}“</p><Edit3 size={14} className="muted" />
          </button>
        )}
      </div>
    </section>
  );
}

// ───────────── Teilen als Story-Karte ─────────────
function ShareSheet({ open, onClose, sc }: { open: boolean; onClose: () => void; sc: Scored }) {
  const s = useAppState();
  const { uid, member, partner, partnerUid } = useMe();
  const [opts, setOpts] = useState({ photo: true, scores: true, people: true, cost: true, time: true });
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const cover = sc.entry.coverId ?? sc.entry.photoIds[0] ?? null;

  async function build(): Promise<Blob> {
    const photo = opts.photo && cover && s.duo ? await imageAsBlob(s.duo.id, cover) : null;
    const tier = sc.score != null ? scoreTier(sc.score) : null;
    const chips = [
      opts.cost && sc.costPerServing != null ? `${formatEuro(sc.costPerServing)} / Portion` : null,
      opts.time && sc.entry.prepMinutes != null ? `⏱ ${formatMinutes(sc.entry.prepMinutes)}` : null,
      sc.entry.category,
    ].filter((x): x is string => !!x);
    return renderCard({
      theme: 'terracotta', photo, kicker: s.duo?.name, title: sc.entry.title,
      big: opts.scores && sc.score != null ? formatScore(sc.score) : undefined,
      bigLabel: opts.scores && tier ? `${tier.emoji} ${tier.label}` : undefined,
      people: opts.people && opts.scores && sc.result.state === 'revealed' && partnerUid
        ? [{ name: member?.displayName ?? '', value: formatScore(sc.result.personal[uid]), color: member?.accent ?? '#fff' }, { name: partner?.displayName ?? '', value: formatScore(sc.result.personal[partnerUid]), color: partner?.accent ?? '#fff' }]
        : undefined,
      chips,
    });
  }

  useEffect(() => {
    if (!open) return;
    let url: string | null = null;
    let alive = true;
    void build().then(b => {
      if (!alive) return;
      url = URL.createObjectURL(b);
      setPreview(url);
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, opts]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Sheet open={open} onClose={onClose} label="Bewertungskarte teilen">
      <div className="stack">
        <h2>Bewertungskarte</h2>
        <div style={{ display: 'grid', placeItems: 'center' }}>
          {preview ? <img src={preview} alt="Vorschau der Bewertungskarte" style={{ width: 180, aspectRatio: '9 / 16', borderRadius: 18, boxShadow: 'var(--shadow-2)' }} /> : <div className="skeleton" style={{ width: 180, aspectRatio: '9 / 16' }} />}
        </div>
        {([['photo', 'Foto'], ['scores', 'Gesamtbewertung'], ['people', 'Einzelbewertungen'], ['cost', 'Kosten'], ['time', 'Zubereitungszeit']] as const).map(([k, label]) => (
          <div key={k} className="row-between"><span>{label}</span><Switch label={label} checked={opts[k]} onChange={v => setOpts(o => ({ ...o, [k]: v }))} /></div>
        ))}
        <button className="btn primary block" disabled={busy} onClick={async () => {
          setBusy(true);
          try {
            const r = await shareOrDownload(await build(), `food-duo-${sc.entry.title.replace(/[^\wäöüß-]+/gi, '-').toLowerCase()}.png`, sc.entry.title);
            if (r === 'downloaded') toast('Bild gespeichert', 'success');
          } catch (err) {
            toast(friendlyError(err), 'error');
          } finally {
            setBusy(false);
          }
        }}><Share2 size={18} /> {busy ? 'Erstelle Bild …' : 'Teilen / Speichern (9:16)'}</button>
      </div>
    </Sheet>
  );
}
