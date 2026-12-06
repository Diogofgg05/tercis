import {applyDensity,readDensity} from './design/density';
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
import './quotation/studio.css';
import './design/tercis-components.css';
import './design/cards.css';
import './quotation/operations.css';
import './design/premium-workspace.css';
import './quotation/commercial-center.css';

// Apply saved density before first paint to prevent layout jumping.
applyDensity(readDensity());

const root=createRoot(document.getElementById('root')!);
if(import.meta.env.DEV&&window.location.pathname==='/__tercis-ui'){
 void import('./design/DesignSystemLab').then(({DesignSystemLab})=>root.render(<StrictMode><DesignSystemLab/></StrictMode>));
}else root.render(
  <StrictMode>
    <AppErrorBoundary><App /></AppErrorBoundary>
  </StrictMode>
);
