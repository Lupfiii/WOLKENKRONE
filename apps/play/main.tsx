import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { UiProvider } from '../../packages/ui/index.js';
import { Play } from './Play.js';

createRoot(document.getElementById('root')!).render(<StrictMode><UiProvider><Play /></UiProvider></StrictMode>);
