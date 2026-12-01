// App-Shell: Bildschirmstapel mit Übergängen, Toasts, Dialoge.
import type { JSX } from 'preact';
import { lazy, Suspense } from 'preact/compat';
import { Modal, Toasts } from './components';
import { useStore, type Route, type ScreenName } from './store';
import { TitleScreen } from './screens/title';
import { HomeScreen } from './screens/home';
import { LibraryScreen } from './screens/library';
import { SongScreen } from './screens/song';
import { PlayScreen } from './screens/play';
import { ResultsScreen } from './screens/results';
import { SettingsScreen } from './screens/settings';
import { CalibrationScreen } from './screens/calibration';
import { ProfileScreen } from './screens/profile';
import { AchievementsScreen } from './screens/achievements';
import { TrainingScreen } from './screens/training';
import { TutorialScreen } from './screens/tutorial';
import { FlowScreen } from './screens/flow';
import { CreditsScreen } from './screens/credits';
import { UpdatesScreen } from './screens/updates';
import { WhatsNew } from './whatsnew';

const EditorScreen = lazy(() => import('./screens/editor').then(m => ({ default: m.EditorScreen })));

const SCREENS: Record<ScreenName, (p: { params?: unknown }) => JSX.Element | null> = {
  title: TitleScreen,
  home: HomeScreen,
  library: LibraryScreen,
  song: SongScreen,
  play: PlayScreen,
  results: ResultsScreen,
  settings: SettingsScreen,
  calibration: CalibrationScreen,
  profile: ProfileScreen,
  achievements: AchievementsScreen,
  training: TrainingScreen,
  tutorial: TutorialScreen,
  flow: FlowScreen,
  credits: CreditsScreen,
  updates: UpdatesScreen,
  editor: (p: { params?: unknown }) => (
    <Suspense fallback={<div class="col" style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><div class="loading-ring" /></div>}>
      <EditorScreen params={p.params} />
    </Suspense>
  ),
};

export function App(): JSX.Element {
  const st = useStore();
  const top = st.stack[st.stack.length - 1];
  const Cur = SCREENS[top.name];
  return (
    <div class={`screens${st.save.settings.reduceMotion ? ' reduce-motion' : ''}`}>
      <ScreenHost key={top.key} route={top} dir={st.dir}>
        <Cur params={top.params} />
      </ScreenHost>
      <WhatsNew />
      <Toasts />
      <Modal />
    </div>
  );
}

function ScreenHost({ route, dir, children }: { route: Route; dir: 'fwd' | 'back'; children: JSX.Element }): JSX.Element {
  const noPad = route.name === 'play' || route.name === 'title' || route.name === 'tutorial';
  return <div class={`screen ${dir === 'back' ? 'enter-back' : 'enter'}${noPad ? ' no-pad' : ''}${route.name === 'title' ? ' title-screen' : ''}`}>{children}</div>;
}
