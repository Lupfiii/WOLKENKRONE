// Gemeinsamer Start von TV, Regie und Controller: Firebase-Startprüfung vor dem ersten Rendern.
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { UiProvider } from '../../packages/ui/index.js';
import { prepareFirebase } from '../../packages/net/firebase.js';
import { DatabaseMissing, Loading } from './components.js';

export function mount(app: ReactNode) {
  const root = createRoot(document.getElementById('root')!);
  const render = (node: ReactNode) => root.render(<StrictMode><UiProvider>{node}</UiProvider></StrictMode>);
  render(<Loading />);
  void prepareFirebase().then(problem => render(problem === 'database-missing' ? <DatabaseMissing /> : app));
}
