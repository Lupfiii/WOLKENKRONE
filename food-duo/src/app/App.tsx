// App-Rahmen: Splash, Anmelde-/Onboarding-Gates, Routing, Navigation, Update-System, Erfolgs-Hinweise.
import { BookOpen, Compass, House, Plus, UserRound, WifiOff, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { unseenReleases } from '../core/changelog';
import { firebaseConfigured } from '../data/firebase';
import { markVersionSeen, revealIfReady } from '../data/repo';
import { onData, startSync, useAppState } from '../data/store';
import { AuthScreen, InviteCard, JoinRoute, OnboardingScreen } from '../screens/Onboarding';
import { HomeScreen } from '../screens/Home';
import { EntryWizard } from '../screens/EntryWizard';
import { EntryDetail } from '../screens/EntryDetail';
import { RateScreen, RevealScreen } from '../screens/Rating';
import { LibraryScreen, RankingScreen } from '../screens/Library';
import { BucketDetail, BucketForm, BucketScreen } from '../screens/Discover';
import { RouletteScreen } from '../screens/Roulette';
import { ShoppingScreen } from '../screens/Shopping';
import { AchievementsScreen, ProfileScreen, StatsScreen, WrappedScreen } from '../screens/Profile';
import { ChangelogScreen, ReleaseCard, SettingsScreen, WeightsScreen } from '../screens/Settings';
import { BadgeIcon } from '../ui/badges';
import { Logo, Modal, Wordmark, fireConfetti } from '../ui/components';
import { getPrefs, haptic, onPrefs } from '../ui/feedback';
import { subscribeToasts, type ToastItem } from '../ui/toast';
import { useAchievements } from './derived';
import { match, navigate, useRoute } from './router';
import { usePwaUpdate } from './pwa';

// ───── Theme ─────
function applyTheme() {
  const pref = getPrefs().theme;
  const dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#15100d' : '#fbf6ef');
}

export function App() {
  const [splash, setSplash] = useState(() => !sessionStorage.getItem('fd-splash'));
  useEffect(() => {
    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyTheme);
    const off = onPrefs(applyTheme);
    startSync();
    const offData = onData(() => revealIfReady());
    const t = setTimeout(() => {
      setSplash(false);
      sessionStorage.setItem('fd-splash', '1');
    }, 2400);
    return () => {
      mq.removeEventListener('change', applyTheme);
      off();
      offData();
      clearTimeout(t);
    };
  }, []);

  return (
    <>
      {splash && (
        <div className="splash" onClick={() => setSplash(false)} aria-hidden>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <Logo size={120} animated />
            <div className="word">FOOD <span style={{ color: 'var(--terracotta)' }}>DUO</span></div>
            <div className="tag">Gemeinsam schmeckt’s besser</div>
          </div>
        </div>
      )}
      <Toasts />
      {firebaseConfigured ? <Gate /> : <SetupNeeded />}
    </>
  );
}

function Toasts() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => subscribeToasts(setItems), []);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map(t => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}
    </div>
  );
}

function SetupNeeded() {
  return (
    <div className="onboard">
      <div className="onboard-hero">
        <Logo size={96} />
        <Wordmark size={28} />
        <h2>Fast geschafft</h2>
        <p className="muted">Diese Installation ist noch nicht mit Firebase verbunden. Hinterlege die Firebase-Web-Konfiguration als <code>VITE_FIREBASE_*</code>-Variablen und baue die App neu (siehe README → „Firebase einrichten“).</p>
      </div>
    </div>
  );
}

function Loading({ label = 'Lade eure Food-Welt …' }: { label?: string }) {
  return (
    <div className="onboard" style={{ justifyContent: 'center', alignItems: 'center', gap: 16 }}>
      <Logo size={72} animated />
      <p className="muted small">{label}</p>
    </div>
  );
}

function Gate() {
  const s = useAppState();
  const { path } = useRoute();
  const join = match('/join/:code', path);
  if (join) return <JoinRoute code={join.code!} />;
  if (!s.authReady) return <Loading label="Verbinde …" />;
  if (!s.user) return <AuthScreen />;
  if (!s.userDocLoaded || (s.userDoc?.duoId && !s.duoLoaded)) return <Loading />;
  if (!s.duo) return <OnboardingScreen />;
  return <Shell />;
}

// ───── Hauptbereich ─────
const TABS = [
  { to: '/', label: 'Home', icon: House, match: (p: string) => p === '/' },
  { to: '/discover', label: 'Entdecken', icon: Compass, match: (p: string) => p.startsWith('/discover') || p.startsWith('/bucket') },
  { to: '/new', label: 'Neu', icon: Plus, match: () => false },
  { to: '/library', label: 'Bibliothek', icon: BookOpen, match: (p: string) => p.startsWith('/library') || p.startsWith('/entry') },
  { to: '/profile', label: 'Profil', icon: UserRound, match: (p: string) => p.startsWith('/profile') || p.startsWith('/settings') },
];

function Shell() {
  const s = useAppState();
  const { path, query } = useRoute();
  const { content, nav } = useMemo(() => resolve(path, query), [path, query]);
  const open = s.entries.filter(e => !e.archived && !e.ratedBy.includes(s.user!.uid)).length;
  return (
    <div className="app">
      {!s.online && <div className="offline-pill"><WifiOff size={13} /> Offline – Änderungen werden später synchronisiert</div>}
      <div key={path} style={{ display: 'contents' }}>{content}</div>
      {nav && (
        <nav className="tabbar" aria-label="Hauptnavigation">
          <div className="tabbar-inner">
            {TABS.map(t =>
              t.to === '/new' ? (
                <button key={t.to} className="tab-add" aria-label="Neuer Eintrag" onClick={() => { haptic('medium'); navigate('/new'); }}><Plus size={28} strokeWidth={2.4} /></button>
              ) : (
                <button key={t.to} className={`tab${t.match(path) ? ' on' : ''}`} aria-current={t.match(path) ? 'page' : undefined} onClick={() => { haptic(); if (!t.match(path) || path !== t.to) navigate(t.to); }}>
                  <t.icon size={23} strokeWidth={t.match(path) ? 2.4 : 1.9} />
                  {t.label}
                  {t.to === '/library' && open > 0 && <span className="badge">{open}</span>}
                </button>
              ),
            )}
          </div>
        </nav>
      )}
      <UpdateCenter />
      <AchievementWatcher />
    </div>
  );
}

function resolve(path: string, query: URLSearchParams): { content: ReactNode; nav: boolean } {
  const m = (p: string) => match(p, path);
  let r: Record<string, string> | null;
  if (path === '/') return { content: <HomeScreen />, nav: true };
  if (path === '/invite') return { content: <InviteWelcome />, nav: false };
  if (path === '/new') return { content: <EntryWizard fromBucketId={query.get('fromBucket') ?? undefined} viaRoulette={query.get('roulette') === '1'} />, nav: false };
  if ((r = m('/entry/:id/edit'))) return { content: <EntryWizard editId={r.id} />, nav: false };
  if ((r = m('/entry/:id/rate'))) return { content: <RateScreen id={r.id!} />, nav: false };
  if ((r = m('/entry/:id/reveal'))) return { content: <RevealScreen id={r.id!} />, nav: false };
  if ((r = m('/entry/:id'))) return { content: <EntryDetail id={r.id!} isNew={query.get('new') === '1'} />, nav: false };
  if (path === '/library') return { content: <LibraryScreen />, nav: true };
  if (path === '/library/ranking') return { content: <RankingScreen />, nav: true };
  if (path === '/discover') return { content: <BucketScreen />, nav: true };
  if (path === '/discover/roulette') return { content: <RouletteScreen />, nav: true };
  if (path === '/discover/shopping') return { content: <ShoppingScreen />, nav: true };
  if (path === '/bucket/new' || path === '/import') return { content: <BucketForm />, nav: false };
  if ((r = m('/bucket/:id/edit'))) return { content: <BucketForm editId={r.id} />, nav: false };
  if ((r = m('/bucket/:id'))) return { content: <BucketDetail id={r.id!} />, nav: false };
  if (path === '/profile') return { content: <ProfileScreen />, nav: true };
  if (path === '/profile/stats') return { content: <StatsScreen />, nav: true };
  if (path === '/profile/achievements') return { content: <AchievementsScreen />, nav: true };
  if (path === '/profile/wrapped') return { content: <WrappedScreen />, nav: !query.get('p') };
  if (path === '/settings') return { content: <SettingsScreen />, nav: true };
  if (path === '/settings/weights') return { content: <WeightsScreen />, nav: false };
  if (path === '/settings/changelog') return { content: <ChangelogScreen />, nav: false };
  return { content: <HomeScreen />, nav: true };
}

function InviteWelcome() {
  return (
    <div className="onboard">
      <div className="onboard-hero">
        <div style={{ fontSize: 72 }} className="fade-up">🎉</div>
        <h1 className="fade-up delay-1">Euer Duo ist bereit!</h1>
        <p className="muted fade-up delay-2" style={{ maxWidth: 320 }}>Lade jetzt deinen Partner ein. Bis dahin kannst du schon Einträge und Wünsche anlegen.</p>
      </div>
      <div className="stack">
        <InviteCard />
        <button className="btn ghost" onClick={() => navigate('/', { replace: true })}>Später einladen</button>
      </div>
    </div>
  );
}

// ───── Update-System ─────
function UpdateCenter() {
  const s = useAppState();
  const { needRefresh, update } = usePwaUpdate();
  const [dismissed, setDismissed] = useState(false);
  const releases = useMemo(() => unseenReleases(s.userDoc?.lastSeenVersion ?? null, __APP_VERSION__), [s.userDoc?.lastSeenVersion]);
  const showNotes = releases.length > 0 && !dismissed;
  // Neue Benutzer: aktuelle Version still als gesehen markieren
  useEffect(() => {
    if (s.userDoc && s.userDoc.lastSeenVersion == null) markVersionSeen(__APP_VERSION__);
  }, [s.userDoc]);
  const latest = releases[0];

  return (
    <>
      {needRefresh && (
        <div className="toasts" style={{ top: 'auto', bottom: 'calc(var(--safe-bottom) + 96px)' }}>
          <div className="toast" style={{ gap: 12 }}>
            <RefreshCw size={16} /> Neue Version verfügbar
            <button className="btn tiny" style={{ background: 'var(--terracotta)', color: '#fff' }} onClick={update}>Aktualisieren</button>
          </div>
        </div>
      )}
      <Modal open={showNotes} label="Neuigkeiten" onClose={() => { setDismissed(true); markVersionSeen(__APP_VERSION__); }}>
        {latest && (
          <div className="stack">
            <div className="row"><Logo size={44} /><div><div className="kicker">Neu in Version</div><h2>{latest.version}</h2></div></div>
            <p className="muted">{latest.title}</p>
            {latest.highlights.map((h, i) => (
              <div key={h.title} className={`card soft row fade-up delay-${i + 1}`} style={{ alignItems: 'flex-start' }}>
                <span style={{ fontSize: 28 }}>{h.emoji}</span>
                <div><strong>{h.title}</strong><p className="small muted">{h.text}</p></div>
              </div>
            ))}
            {releases.map(r => <ReleaseCard key={r.version} r={r} />)}
            <button className="btn primary block" onClick={() => { setDismissed(true); markVersionSeen(__APP_VERSION__); }}>Los geht’s</button>
          </div>
        )}
      </Modal>
    </>
  );
}

// ───── Neue Erfolge feiern ─────
function AchievementWatcher() {
  const s = useAppState();
  const ach = useAchievements();
  const uid = s.user?.uid ?? '';
  const key = `fd-ach-seen-${uid}`;
  const [shown, setShown] = useState<typeof ach>([]);
  const first = useRef(true);
  useEffect(() => {
    if (!s.synced.entries || !s.synced.ratings) return;
    const unlocked = ach.filter(a => a.unlocked).map(a => a.def.id);
    const raw = localStorage.getItem(key);
    if (raw == null) {
      // Erstes Laden auf diesem Gerät: bestehende Erfolge nicht erneut feiern
      localStorage.setItem(key, JSON.stringify(unlocked));
      first.current = false;
      return;
    }
    const seen = new Set<string>(JSON.parse(raw) as string[]);
    const fresh = ach.filter(a => a.unlocked && !seen.has(a.def.id));
    if (fresh.length) {
      localStorage.setItem(key, JSON.stringify(unlocked));
      setShown(fresh);
      setTimeout(() => fireConfetti(2), 300);
      haptic('success');
    }
  }, [ach, s.synced.entries, s.synced.ratings, key]);
  const a = shown[0];
  return (
    <Modal open={!!a} onClose={() => setShown(shown.slice(1))} label="Erfolg freigeschaltet">
      {a && (
        <div className="stack center" style={{ alignItems: 'center' }}>
          <div className="kicker">Erfolg freigeschaltet</div>
          <div className="shine" style={{ borderRadius: '50%', animation: 'pop-in 0.7s var(--spring) both' }}><BadgeIcon icon={a.def.icon} size={120} index={Math.max(0, ach.findIndex(x => x.def.id === a.def.id))} /></div>
          <h1>{a.def.title}</h1>
          <p className="muted">{a.def.description}</p>
          <button className="btn primary block" onClick={() => setShown(shown.slice(1))}>Yay! 🎉</button>
        </div>
      )}
    </Modal>
  );
}
