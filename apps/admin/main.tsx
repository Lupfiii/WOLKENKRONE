import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { UiProvider } from '../../packages/ui/index.js';
import { Admin } from './Admin.js';

createRoot(document.getElementById('root')!).render(<StrictMode><UiProvider><Admin /></UiProvider></StrictMode>);
