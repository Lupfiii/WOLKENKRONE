// Einstellungen: Profil, Duo, Gewichtung, Darstellung, Daten (Export/Import/Demo/Löschen), Updates.
import { Camera, Database, FileDown, FileUp, Info, LogOut, Moon, Plus, Scale, ScrollText, Sparkles, Sun, Trash2, UserMinus, Wand2 } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { CHANGELOG } from '../core/changelog';
import { DEFAULT_CRITERIA, type Criterion } from '../core/model';
import { weightPercents } from '../core/scoring';
import { loadDemoData, removeDemoData, exportBackup, restoreBackup } from '../data/backupIo';
import { avatarDataUrl } from '../data/images';
import { answerCriteria, deleteAccount, deleteAllDuoData, friendlyError, leaveDuo, proposeCriteria, signOut, updateDuo, updateProfile, validateCriteria } from '../data/repo';
import { useAppState, useMe } from '../data/store';
import { navigate } from '../app/router';
import { Avatar, Confirm, Modal, Segmented, Switch, TopBar } from '../ui/components';
import { getPrefs, onPrefs, setPrefs, haptic, type DevicePrefs } from '../ui/feedback';
import { toast } from '../ui/toast';
import { ACCENTS, InviteCard } from './Onboarding';
import { NavRow } from './Profile';

function usePrefs(): DevicePrefs {
  const raw = useSyncExternalStore(onPrefs, () => localStorage.getItem('fd-prefs') ?? '');
  void raw;
  return getPrefs();
}

export function SettingsScreen() {
  const s = useAppState();
  const { member, partner } = useMe();
  const prefs = usePrefs();
  const [name, setName] = useState(member?.displayName ?? '');
  const [duoName, setDuoName] = useState(s.duo?.name ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'leave' | 'wipe' | 'demo-remove' | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [wipeText, setWipeText] = useState('');
  const hasDemo = s.entries.some(e => e.demo) || s.bucket.some(b => b.demo);
  const solo = (s.duo?.members.length ?? 0) < 2;

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      toast(friendlyError(e), 'error');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="page stack-l">
      <TopBar back="/profile" title="Einstellungen" />

      <section className="card stack">
        <h3>Dein Profil</h3>
        <div className="row">
          <label style={{ position: 'relative', cursor: 'pointer' }} aria-label="Profilbild ändern">
            <Avatar member={member} size={72} />
            <span className="icon-btn" style={{ position: 'absolute', right: -6, bottom: -6, width: 32, height: 32 }}><Camera size={15} /></span>
            <input type="file" accept="image/*" hidden onChange={async e => { const f = e.target.files?.[0]; if (f) try { updateProfile({ avatar: await avatarDataUrl(f) }); } catch (err) { toast(friendlyError(err), 'error'); } }} />
          </label>
          <div className="grow stack-s">
            <input className="input" value={name} maxLength={40} onChange={e => setName(e.target.value)} aria-label="Name" />
            {name.trim() && name !== member?.displayName && <button className="btn small" onClick={() => { updateProfile({ displayName: name }); toast('Gespeichert', 'success'); }}>Namen speichern</button>}
          </div>
        </div>
        <div className="field">
          <span>Akzentfarbe</span>
          <div className="row wrap" style={{ gap: 12 }}>
            {ACCENTS.map(c => <button key={c} className={`color-dot${member?.accent?.toLowerCase() === c.toLowerCase() ? ' on' : ''}`} style={{ background: c, color: c }} aria-label={`Farbe ${c}`} onClick={() => { haptic(); updateProfile({ accent: c }); }} />)}
          </div>
        </div>
        {member?.avatar && <button className="btn ghost small" onClick={() => updateProfile({ avatar: null })}>Profilbild entfernen</button>}
      </section>

      <section className="card stack">
        <h3>Euer Duo</h3>
        <div className="row">
          <input className="input grow" value={duoName} maxLength={40} onChange={e => setDuoName(e.target.value)} aria-label="Duo-Name" />
          {duoName.trim() && duoName !== s.duo?.name && <button className="btn small" onClick={() => { try { updateDuo({ name: duoName }); toast('Gespeichert', 'success'); } catch (e) { toast(friendlyError(e), 'error'); } }}>Speichern</button>}
        </div>
        <div className="row">
          <Avatar member={member} size={34} />
          {partner ? <><Avatar member={partner} size={34} /><span className="small muted">{member?.displayName} & {partner.displayName}</span></> : <span className="small muted">Noch kein Partner verbunden</span>}
        </div>
        <div className="row-between"><span>Challenges anzeigen</span><Switch label="Challenges anzeigen" checked={s.duo?.prefs.challenges !== false} onChange={v => updateDuo({ prefs: { challenges: v } })} /></div>
      </section>
      {solo && <InviteCard />}

      <section className="stack-s">
        <NavRow icon={<Scale size={20} />} title="Bewertungskategorien & Gewichtung" sub={s.duo?.pendingCriteria ? 'Vorschlag wartet auf Bestätigung' : 'Gemeinsam festlegen'} to="/settings/weights" />
        <NavRow icon={<ScrollText size={20} />} title="Neuigkeiten & Versionen" sub={`Version ${__APP_VERSION__}`} to="/settings/changelog" />
      </section>

      <section className="card stack">
        <h3>Darstellung & Feedback</h3>
        <Segmented<DevicePrefs['theme']> value={prefs.theme} onChange={theme => setPrefs({ theme })} options={[
          { value: 'system', label: 'Automatisch' }, { value: 'light', label: <><Sun size={14} /> Hell</> }, { value: 'dark', label: <><Moon size={14} /> Dunkel</> },
        ]} />
        <div className="row-between"><span>Haptisches Feedback</span><Switch label="Haptik" checked={prefs.haptics} onChange={v => setPrefs({ haptics: v })} /></div>
        <div className="row-between"><span>Soundeffekte</span><Switch label="Sounds" checked={prefs.sounds} onChange={v => setPrefs({ sounds: v })} /></div>
        <div className="row-between"><span>Konfetti bei Top-Bewertungen</span><Switch label="Konfetti" checked={prefs.confetti} onChange={v => setPrefs({ confetti: v })} /></div>
        <p className="tiny muted">Diese Einstellungen gelten nur für dieses Gerät.</p>
      </section>

      <section className="card stack">
        <div className="row"><Database size={18} /><h3>Daten</h3></div>
        <button className="btn outline block" disabled={!!busy} onClick={() => run('export', async () => {
          const blob = await exportBackup(m => setBusy(m));
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `food-duo-sicherung-${new Date().toISOString().slice(0, 10)}.json`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          toast('Sicherung erstellt', 'success');
        })}><FileDown size={18} /> {busy && busy !== 'import' ? busy : 'Vollständigen Export herunterladen'}</button>
        <label className={`btn outline block${busy ? ' disabled' : ''}`} style={{ cursor: 'pointer' }}>
          <FileUp size={18} /> Sicherung wiederherstellen
          <input type="file" accept="application/json,.json" hidden onChange={e => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            void run('import', async () => {
              const r = await restoreBackup(await f.text(), m => setBusy(m));
              toast(`Wiederhergestellt: ${r.entries} Einträge, ${r.ratings} Bewertungen, ${r.bucket} Wünsche, ${r.images} Fotos${r.skipped ? ` · ${r.skipped} bereits vorhanden` : ''}`, 'success', 6000);
            });
          }} />
        </label>
        <p className="tiny muted">Die Sicherung enthält alle Einträge, eure sichtbaren Bewertungen, Fotos, Bucketlist und Einkaufsliste. Beim Wiederherstellen wird nichts überschrieben. Bewertungen deines Partners stellt dein Partner mit derselben Datei selbst wieder her (Blind-Rating-Schutz).</p>
        <div className="divider" />
        <div className="row"><Sparkles size={18} color="#6b5bd1" /><strong>Demo-Modus</strong></div>
        <p className="small muted">Lädt klar als „Demo“ gekennzeichnete Beispielgerichte und -wünsche zum Ausprobieren. Sie zählen nicht für Erfolge und lassen sich jederzeit entfernen.</p>
        {hasDemo ? (
          <button className="btn outline block" onClick={() => setConfirm('demo-remove')}><Trash2 size={16} /> Demo-Daten entfernen</button>
        ) : (
          <button className="btn outline block" disabled={!!busy} onClick={() => run('demo', async () => { await loadDemoData(m => setBusy(m)); toast('Demo-Daten geladen', 'success'); navigate('/'); })}><Wand2 size={16} /> Demo-Daten laden</button>
        )}
      </section>

      <section className="card stack">
        <h3>Konto</h3>
        <button className="btn outline block" onClick={() => signOut()}><LogOut size={16} /> Abmelden</button>
        {!solo && <button className="btn danger block" onClick={() => setConfirm('leave')}><UserMinus size={16} /> Duo verlassen</button>}
        <button className="btn danger block" onClick={() => setConfirm('wipe')}><Trash2 size={16} /> Alle Duo-Daten löschen</button>
        <button className="btn danger block" onClick={() => setDeleteOpen(true)}><Trash2 size={16} /> Konto vollständig löschen</button>
      </section>
      <p className="tiny muted center"><Info size={11} /> FOOD DUO {__APP_VERSION__} · Build {__BUILD_TIME__.slice(0, 10)} · privat & werbefrei</p>

      <Confirm open={confirm === 'demo-remove'} onClose={() => setConfirm(null)} title="Demo-Daten entfernen?" text="Alle als Demo gekennzeichneten Einträge, Bewertungen, Fotos und Wünsche werden gelöscht." confirmLabel="Entfernen" danger onConfirm={() => toast(`${removeDemoData()} Demo-Elemente entfernt`, 'success')} />
      <Confirm open={confirm === 'leave'} onClose={() => setConfirm(null)} title="Duo verlassen?" text={`${partner?.displayName ?? 'Dein Partner'} behält alle gemeinsamen Daten. Du kannst später einem neuen Duo beitreten.`} confirmLabel="Verlassen" danger onConfirm={() => run('leave', leaveDuo)} />
      <Modal open={confirm === 'wipe'} onClose={() => setConfirm(null)} label="Alle Duo-Daten löschen">
        <div className="stack">
          <h2>Wirklich alles löschen?</h2>
          <p className="muted small">Alle Einträge, Bewertungen, Fotos, Bucketlist, Einkaufsliste und Profile dieses Duos werden unwiderruflich gelöscht – auch für {partner?.displayName ?? 'deinen Partner'}. Tipp: Vorher einen Export herunterladen.</p>
          <label className="field"><span>Zum Bestätigen „{s.duo?.name}“ eingeben</span><input className="input" value={wipeText} onChange={e => setWipeText(e.target.value)} /></label>
          <button className="btn danger block" disabled={wipeText.trim() !== s.duo?.name || !!busy} onClick={() => run('wipe', async () => { await deleteAllDuoData(); setConfirm(null); toast('Alle Duo-Daten wurden gelöscht', 'success'); navigate('/', { replace: true }); })}>
            {busy === 'wipe' ? 'Lösche …' : 'Endgültig löschen'}
          </button>
        </div>
      </Modal>
      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} label="Konto löschen">
        <div className="stack">
          <h2>Konto löschen</h2>
          <p className="muted small">Dein Login wird gelöscht und du verlässt das Duo. {solo ? 'Da du allein im Duo bist, werden alle Duo-Daten gelöscht.' : 'Die gemeinsamen Daten bleiben für deinen Partner erhalten.'}</p>
          <label className="field"><span>Passwort zur Bestätigung</span><input className="input" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
          <button className="btn danger block" disabled={!password || !!busy} onClick={() => run('delete', async () => { await deleteAccount(password); toast('Konto gelöscht', 'success'); })}>{busy === 'delete' ? 'Lösche …' : 'Konto endgültig löschen'}</button>
        </div>
      </Modal>
    </div>
  );
}

// ───────────── Gewichtung ─────────────
export function WeightsScreen() {
  const s = useAppState();
  const { uid, partner } = useMe();
  const duo = s.duo!;
  const pending = duo.pendingCriteria;
  const [list, setList] = useState<Criterion[]>(() => (pending && pending.by === uid ? pending.criteria : duo.criteria));
  const [error, setError] = useState<string | null>(null);
  const pct = weightPercents(list);
  const solo = duo.members.length < 2;
  const changed = JSON.stringify(list) !== JSON.stringify(duo.criteria);

  function submit() {
    const err = validateCriteria(list);
    setError(err);
    if (err) return;
    try {
      proposeCriteria(list);
      toast(solo ? 'Gewichtung gespeichert' : `Vorschlag an ${partner?.displayName ?? 'deinen Partner'} gesendet`, 'success');
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  return (
    <div className="page stack-l">
      <TopBar back="/settings" title="Gewichtung" kicker="Bewertungskategorien" />
      {pending && pending.by !== uid && (
        <div className="card stack" style={{ background: 'color-mix(in srgb, var(--orange) 14%, var(--surface))' }}>
          <strong>{partner?.displayName ?? 'Dein Partner'} schlägt diese Gewichtung vor:</strong>
          {pending.criteria.map(c => <div key={c.id} className="row-between small"><span>{c.emoji} {c.label}</span><strong>{Math.round(weightPercents(pending.criteria)[c.id] ?? 0)} %</strong></div>)}
          <div className="row">
            <button className="btn ghost grow" onClick={() => answerCriteria(false)}>Ablehnen</button>
            <button className="btn primary grow" onClick={() => { answerCriteria(true); toast('Neue Gewichtung gilt ab sofort', 'success'); }}>Annehmen</button>
          </div>
        </div>
      )}
      {pending && pending.by === uid && <div className="banner">⏳ Dein Vorschlag wartet auf {partner?.displayName ?? 'deinen Partner'}.</div>}
      <p className="small muted">Gewichtungen werden automatisch auf 100 % normiert. Änderungen gelten für alle Bewertungen (auch rückwirkend) – {solo ? 'du kannst sie direkt übernehmen.' : 'deshalb muss dein Partner zustimmen.'} Beim Aufwand gilt: 10 Punkte = sehr geringer Aufwand.</p>
      <div className="stack">
        {list.map((c, i) => (
          <div key={c.id} className="slider-row stack-s">
            <div className="row">
              <input className="input" style={{ width: 58, padding: '10px', textAlign: 'center' }} value={c.emoji} maxLength={4} aria-label="Symbol" onChange={e => { const l = [...list]; l[i] = { ...c, emoji: e.target.value }; setList(l); }} />
              <input className="input grow" value={c.label} maxLength={32} aria-label="Kategoriename" disabled={c.builtin} onChange={e => { const l = [...list]; l[i] = { ...c, label: e.target.value }; setList(l); }} />
              <strong style={{ width: 52, textAlign: 'right' }}>{Math.round(pct[c.id] ?? 0)} %</strong>
            </div>
            <input className="range" type="range" min={0} max={60} step={1} value={c.weight} style={{ ['--fill' as string]: `${(c.weight / 60) * 100}%` }} aria-label={`Gewicht ${c.label}`} onChange={e => { const l = [...list]; l[i] = { ...c, weight: Number(e.target.value) }; setList(l); }} />
            {!c.builtin && <button className="link-btn" style={{ alignSelf: 'flex-end', color: 'var(--danger)' }} onClick={() => setList(list.filter(x => x.id !== c.id))}>Entfernen</button>}
          </div>
        ))}
        {list.length < 12 && (
          <button className="btn outline small" onClick={() => setList([...list, { id: `c${Date.now().toString(36).slice(-6)}`, label: 'Neue Kategorie', weight: 10, emoji: '⭐', hintLow: 'schwach', hintHigh: 'top' }])}>
            <Plus size={16} /> Eigene Kategorie
          </button>
        )}
        <button className="btn ghost small" onClick={() => setList(DEFAULT_CRITERIA.concat(list.filter(c => !c.builtin)).map(c => ({ ...c })))}>Standardgewichte wiederherstellen</button>
        {error && <div className="error-text">{error}</div>}
        <button className="btn primary block" disabled={!changed && !(pending && pending.by === uid)} onClick={submit}>{solo ? 'Übernehmen' : 'Als Vorschlag senden'}</button>
      </div>
    </div>
  );
}

// ───────────── Changelog ─────────────
export function ChangelogScreen() {
  return (
    <div className="page stack-l">
      <TopBar back="/settings" title="Neuigkeiten" kicker={`Installiert: ${__APP_VERSION__}`} />
      {CHANGELOG.map(r => <ReleaseCard key={r.version} r={r} />)}
    </div>
  );
}

export function ReleaseCard({ r }: { r: (typeof CHANGELOG)[number] }) {
  return (
    <section className="card stack">
      <div className="row-between"><h2>Version {r.version}</h2><span className="small muted">{new Date(r.date).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
      <p className="muted">{r.title}</p>
      {r.features.length > 0 && <List title="Neu" items={r.features} />}
      {r.improvements.length > 0 && <List title="Verbessert" items={r.improvements} />}
      {r.fixes.length > 0 && <List title="Behoben" items={r.fixes} />}
    </section>
  );
}
function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="stack-s">
      <div className="kicker">{title}</div>
      <ul style={{ margin: 0, paddingLeft: 20 }} className="stack-s">{items.map(i => <li key={i} className="small">{i}</li>)}</ul>
    </div>
  );
}
