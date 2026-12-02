import {readPreference} from './lib/browserStorage';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import {AppErrorBoundary} from './components/AppErrorBoundary';
import './index.css';
import './workspace-refresh.css';
import './product-dialogs.css';
import './settings-layout.css';
import './commercial-layout.css';
import './quote-composer.css';
import './workspace-experience.css';
import './quote-studio.css';
import './quotes-workspace.css';
import './crm-catalog.css';
import './communication-reports.css';
import './crm-quality.css';
import './workspace-accessibility.css';
import './design/studio.css';
import './design/tercis-ui.css';
import './design/public.css';
import './design/controls.css';
import './design/field-system.css';
import './design/workspace-ui.css';

// Apply saved density before first paint to prevent layout jumping.
document.documentElement.classList.toggle('tercis-compact',readPreference('tercis:compact-ui') !== 'false');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary><App /></AppErrorBoundary>
  </StrictMode>
);
