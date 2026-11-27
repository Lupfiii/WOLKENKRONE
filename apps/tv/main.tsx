import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { UiProvider } from '../../packages/ui/index.js';
import { Tv } from './Tv.js';

createRoot(document.getElementById('root')!).render(<StrictMode><UiProvider><Tv /></UiProvider></StrictMode>);
