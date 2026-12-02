// Anmeldung, Registrierung, Onboarding (Profil, Duo erstellen, Partner einladen/beitreten).
import { Camera, Check, Copy, KeyRound, Mail, Share2, Sparkles, UserPlus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatInviteCode, normalizeInviteCode } from '../core/misc';
import { avatarDataUrl } from '../data/images';
import { createDuo, createInvite, friendlyError, joinDuo, lookupInvite, resetPassword, signIn, signOut, signUp } from '../data/repo';
import { useAppState } from '../data/store';
import { navigate } from '../app/router';
import { Avatar, Logo, Segmented, Wordmark } from '../ui/components';
import { haptic } from '../ui/feedback';
import { toast } from '../ui/toast';

export const ACCENTS = ['#C65D3B', '#E8913A', '#75844A', '#B5835A', '#9C5B7A', '#4F7C82', '#D4A63A', '#5D6E9E'];
const PENDING_KEY = 'fd-pending-invite';

export function rememberInvite(code: string) {
  sessionStorage.setItem(PENDING_KEY, code);
}
function pendingInvite(): string | null {
  return sessionStorage.getItem(PENDING_KEY);
}
function clearInvite() {
  sessionStorage.removeItem(PENDING_KEY);
}

export function inviteLink(code: string): string {
  return `${location.origin}${location.pathname}#/join/${code}`;
}

// ───────────── Anmeldung ─────────────
export function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'register'>(pendingInvite() ? 'register' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invited = pendingInvite();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') await signIn(email, password);
      else await signUp(email, password);
      haptic('success');
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function forgot() {
    if (!email.includes('@')) {
      setError('Gib zuerst deine E-Mail-Adresse ein.');
      return;
    }
    try {
      await resetPassword(email);
      toast('E-Mail zum Zurücksetzen ist unterwegs.', 'success');
    } catch (err) {
      setError(friendlyError(err));
    }
  }

  return (
    <div className="onboard">
      <div className="onboard-hero">
        <Logo size={96} animated />
        <Wordmark size={30} />
        <p className="muted" style={{ maxWidth: 300 }}>Euer gemeinsames Food-Tagebuch. Trends testen, blind bewerten, Erinnerungen sammeln.</p>
        {invited && (
          <div className="banner accent fade-up">
            <UserPlus size={18} /> Du wurdest in ein Food Duo eingeladen – melde dich an, um beizutreten.
          </div>
        )}
      </div>
      <form className="stack" onSubmit={submit}>
        <Segmented value={mode} onChange={setMode} options={[{ value: 'login', label: 'Anmelden' }, { value: 'register', label: 'Registrieren' }]} />
        <label className="field">
          <span>E-Mail</span>
          <input className="input" type="email" autoComplete="email" inputMode="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="du@beispiel.de" />
        </label>
        <label className="field">
          <span>Passwort</span>
          <input className="input" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 8 : 1} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === 'register' ? 'mindestens 8 Zeichen' : '••••••••'} />
        </label>
        {error && <div className="error-text" role="alert">{error}</div>}
        <button className="btn primary block" disabled={busy} type="submit">
          {busy ? 'Einen Moment …' : mode === 'login' ? 'Anmelden' : 'Konto erstellen'}
        </button>
        {mode === 'login' && (
          <button type="button" className="btn ghost small" onClick={forgot}>
            <KeyRound size={16} /> Passwort vergessen?
          </button>
        )}
        <p className="tiny muted center">Eure Daten sind privat und nur für euch beide sichtbar.</p>
      </form>
    </div>
  );
}

// ───────────── Onboarding ─────────────
type Step = 'welcome' | 'profile' | 'choice' | 'create' | 'join';

const SLIDES = [
  { emoji: '📸', title: 'Gemeinsam probieren', text: 'Haltet virale Rezepte und Food-Trends mit Fotos, Kosten und Erinnerungen fest.' },
  { emoji: '🙈', title: 'Blind bewerten', text: 'Jeder bewertet für sich. Erst wenn ihr beide fertig seid, wird enthüllt – mit Spannung.' },
  { emoji: '🏆', title: 'Rankings & Rückblicke', text: 'Bestenlisten, Erfolge, Roulette und euer persönliches Food Wrapped.' },
];

export function OnboardingScreen() {
  const s = useAppState();
  const [step, setStep] = useState<Step>(pendingInvite() ? 'profile' : 'welcome');
  const [slide, setSlide] = useState(0);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [accent, setAccent] = useState(ACCENTS[0]!);
  const [duoName, setDuoName] = useState('');
  const [code, setCode] = useState(pendingInvite() ?? '');
  const [invite, setInvite] = useState<{ code: string; duoId: string; duoName: string; inviterName: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const profile = { displayName: name.trim(), avatar, accent };

  async function pickAvatar(file: File | undefined) {
    if (!file) return;
    try {
      setAvatar(await avatarDataUrl(file));
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  // Einladungscode prüfen, sobald das Profil steht
  useEffect(() => {
    if (step === 'join' && code && normalizeInviteCode(code) && !invite) void run(async () => setInvite(await lookupInvite(code)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  if (step === 'welcome') {
    const sl = SLIDES[slide]!;
    return (
      <div className="onboard">
        <div className="onboard-hero" key={slide}>
          <div className="fade-up" style={{ fontSize: 84 }}>{sl.emoji}</div>
          <h1 className="fade-up delay-1">{sl.title}</h1>
          <p className="muted fade-up delay-2" style={{ maxWidth: 320 }}>{sl.text}</p>
        </div>
        <div className="stack">
          <div className="steps-dots">{SLIDES.map((_, i) => <i key={i} className={i <= slide ? 'on' : ''} />)}</div>
          <button className="btn primary block" onClick={() => (slide < SLIDES.length - 1 ? setSlide(slide + 1) : setStep('profile'))}>
            {slide < SLIDES.length - 1 ? 'Weiter' : 'Los geht’s'}
          </button>
          <button className="btn ghost small" onClick={() => setStep('profile')}>Überspringen</button>
        </div>
      </div>
    );
  }

  if (step === 'profile') {
    return (
      <div className="onboard">
        <div className="stack-l" style={{ flex: 1 }}>
          <div>
            <div className="kicker">Schritt 1 von 2</div>
            <h1 style={{ marginTop: 6 }}>Wer bist du?</h1>
          </div>
          <div className="row" style={{ justifyContent: 'center' }}>
            <label style={{ position: 'relative', cursor: 'pointer' }} aria-label="Profilbild wählen">
              <Avatar member={{ displayName: name || '?', avatar, accent }} size={112} />
              <span className="icon-btn" style={{ position: 'absolute', right: -4, bottom: -4 }}><Camera size={18} /></span>
              <input type="file" accept="image/*" hidden onChange={e => pickAvatar(e.target.files?.[0])} />
            </label>
          </div>
          <label className="field">
            <span>Dein Name</span>
            <input className="input big" value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="z. B. Lena" autoComplete="given-name" />
          </label>
          <div className="field">
            <span>Deine Akzentfarbe</span>
            <div className="row wrap" style={{ gap: 12 }}>
              {ACCENTS.map(c => (
                <button key={c} className={`color-dot${c === accent ? ' on' : ''}`} style={{ background: c, color: c }} aria-label={`Farbe ${c}`} onClick={() => { haptic(); setAccent(c); }} />
              ))}
            </div>
          </div>
        </div>
        <div className="stack mt">
          <button className="btn primary block" disabled={!name.trim()} onClick={() => setStep(pendingInvite() ? 'join' : 'choice')}>Weiter</button>
          <button className="btn ghost small" onClick={() => signOut()}>Abmelden ({s.user?.email})</button>
        </div>
      </div>
    );
  }

  if (step === 'choice') {
    return (
      <div className="onboard">
        <div className="stack-l" style={{ flex: 1 }}>
          <div>
            <div className="kicker">Schritt 2 von 2</div>
            <h1 style={{ marginTop: 6 }}>Euer Duo</h1>
            <p className="muted mt-s">Erstelle euren gemeinsamen Bereich oder tritt dem deines Partners bei.</p>
          </div>
          <button className="card tappable stack-s" style={{ textAlign: 'left' }} onClick={() => setStep('create')}>
            <div className="row"><span className="list-row ico" style={{ border: 0, padding: 0 }}><Sparkles size={20} /></span><h3>Neues Duo erstellen</h3></div>
            <p className="muted small">Du legst den Bereich an und lädst deinen Partner per Code oder Link ein.</p>
          </button>
          <button className="card tappable stack-s" style={{ textAlign: 'left' }} onClick={() => setStep('join')}>
            <div className="row"><span className="list-row ico" style={{ border: 0, padding: 0 }}><Users size={20} /></span><h3>Mit Code beitreten</h3></div>
            <p className="muted small">Dein Partner hat schon ein Duo? Gib den Einladungscode ein.</p>
          </button>
        </div>
        <button className="btn ghost small mt" onClick={() => setStep('profile')}>Zurück</button>
      </div>
    );
  }

  if (step === 'create') {
    return (
      <div className="onboard">
        <div className="stack-l" style={{ flex: 1 }}>
          <h1>Wie heißt ihr zwei?</h1>
          <label className="field">
            <span>Duo-Name</span>
            <input className="input big" value={duoName} maxLength={40} onChange={e => setDuoName(e.target.value)} placeholder="z. B. Lena & Tom" />
          </label>
          <div className="chips wrap">
            {['Team Lecker', 'Die Feinschmecker', 'Food Buddies', 'Snack Attack'].map(n => (
              <button key={n} className="chip" onClick={() => setDuoName(n)}>{n}</button>
            ))}
          </div>
          {error && <div className="error-text" role="alert">{error}</div>}
        </div>
        <div className="stack mt">
          <button className="btn primary block" disabled={busy || !duoName.trim()} onClick={() => run(async () => { await createDuo(duoName, profile); haptic('success'); navigate('/invite', { replace: true }); })}>
            {busy ? 'Wird erstellt …' : 'Duo erstellen'}
          </button>
          <button className="btn ghost small" onClick={() => setStep('choice')}>Zurück</button>
        </div>
      </div>
    );
  }

  if (step === 'join') {
    return (
      <div className="onboard">
        <div className="stack-l" style={{ flex: 1 }}>
          <h1>Einladung annehmen</h1>
          <label className="field">
            <span>Einladungscode</span>
            <input className="input big" style={{ letterSpacing: '0.1em', textTransform: 'uppercase' }} value={code} onChange={e => { setCode(e.target.value); setInvite(null); }} placeholder="ABCD-EFGH-2345" autoCapitalize="characters" autoComplete="off" />
          </label>
          {invite && (
            <div className="card fade-up stack-s">
              <div className="kicker">Einladung von {invite.inviterName}</div>
              <h2>{invite.duoName}</h2>
              <p className="muted small">Ihr teilt euch Rezepte, Bucketlist, Einkaufsliste und Statistiken. Eure Bewertungen bleiben persönlich.</p>
            </div>
          )}
          {error && <div className="error-text" role="alert">{error}</div>}
        </div>
        <div className="stack mt">
          {!invite ? (
            <button className="btn primary block" disabled={busy || !code.trim()} onClick={() => run(async () => setInvite(await lookupInvite(code)))}>
              {busy ? 'Prüfe …' : 'Code prüfen'}
            </button>
          ) : (
            <button className="btn primary block" disabled={busy} onClick={() => run(async () => { await joinDuo(invite.code, invite.duoId, profile); clearInvite(); haptic('success'); toast(`Willkommen bei ${invite.duoName}!`, 'success'); navigate('/', { replace: true }); })}>
              {busy ? 'Trete bei …' : `${invite.duoName} beitreten`}
            </button>
          )}
          <button className="btn ghost small" onClick={() => { clearInvite(); setStep('choice'); }}>Zurück</button>
        </div>
      </div>
    );
  }

  return null;
}

// ───────────── Partner einladen ─────────────
export function InviteCard({ compact = false }: { compact?: boolean }) {
  const [inv, setInv] = useState<{ code: string; expiresAt: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function make() {
    setBusy(true);
    try {
      setInv(await createInvite());
      haptic('success');
    } catch (e) {
      toast(friendlyError(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!inv) return;
    const url = inviteLink(inv.code);
    const text = `Lass uns gemeinsam Food-Trends testen! Tritt meinem FOOD DUO bei: ${url} (Code: ${formatInviteCode(inv.code)})`;
    try {
      if (navigator.share) await navigator.share({ title: 'FOOD DUO Einladung', text, url });
      else {
        await navigator.clipboard.writeText(text);
        toast('Einladung kopiert', 'success');
      }
    } catch {
      /* abgebrochen */
    }
  }

  return (
    <div className="card stack">
      <div className="row">
        <Mail size={20} color="var(--terracotta)" />
        <h3 className="grow">Partner einladen</h3>
      </div>
      {!compact && <p className="muted small">Der Code ist 7 Tage gültig, kann nur einmal verwendet werden und lässt sich nicht erraten.</p>}
      {inv ? (
        <>
          <div className="code-box" aria-label="Einladungscode">{formatInviteCode(inv.code)}</div>
          <div className="row">
            <button className="btn outline grow small" onClick={async () => { await navigator.clipboard.writeText(formatInviteCode(inv.code)); setCopied(true); haptic(); }}>
              {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Kopiert' : 'Code kopieren'}
            </button>
            <button className="btn primary grow small" onClick={share}><Share2 size={16} /> Link teilen</button>
          </div>
          <p className="tiny muted center">Gültig bis {new Date(inv.expiresAt).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}</p>
        </>
      ) : (
        <button className="btn primary block" disabled={busy} onClick={make}>{busy ? 'Erzeuge Code …' : 'Einladungscode erzeugen'}</button>
      )}
    </div>
  );
}

export function JoinRoute({ code }: { code: string }) {
  const s = useAppState();
  useEffect(() => {
    const c = normalizeInviteCode(code);
    if (c) rememberInvite(c);
    if (s.duo) {
      toast('Du bist bereits Teil eines Duos.', 'info');
      clearInvite();
    }
    navigate('/', { replace: true });
  }, [code, s.duo]);
  return null;
}
