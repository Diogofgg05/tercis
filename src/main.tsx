import {readPreference} from './lib/browserStorage';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './workspace-refresh.css';
import './product-dialogs.css';
import './settings-layout.css';
import './commercial-layout.css';
import './quote-composer.css';

// Apply saved density before first paint to prevent layout jumping.
document.documentElement.classList.toggle('tercis-compact',readPreference('tercis:compact-ui') !== 'false');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
