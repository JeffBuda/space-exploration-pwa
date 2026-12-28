/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/vanillajs" />
import './app/startConsoleCapture';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { recordAppRun } from './hooks/useAppInstall';
import { TapRhythmProvider } from './hooks/TapRhythmProvider';
import { AppErrorBoundary } from './components/layout/AppErrorBoundary';
import { APP_VERSION } from './lib/appVersion';
import { pwaUpdateStore } from './lib/pwaUpdateStore';
import { startServiceWorker } from './lib/registerServiceWorker';
import './index.css';

// Remember when this device first ran this version: the Game tab shows it as installed/updated.
recordAppRun(APP_VERSION);

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Mount point #root not found');
}
ReactDOM.createRoot(rootEl).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <TapRhythmProvider>
        <App />
      </TapRhythmProvider>
    </AppErrorBoundary>
  </React.StrictMode>
);

// Offline support + update prompt. Production builds only: the dev server has no service worker.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  startServiceWorker({ register: registerSW, store: pwaUpdateStore });
}
