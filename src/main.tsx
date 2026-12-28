/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/vanillajs" />
import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { TapRhythmProvider } from './hooks/TapRhythmProvider';
import { AppErrorBoundary } from './components/layout/AppErrorBoundary';
import { APP_VERSION } from './lib/appVersion';
import { installConsoleBuffer } from './lib/consoleBuffer';
import { pageStorage, recordRun } from './lib/installRecord';
import { pwaUpdateStore } from './lib/pwaUpdateStore';
import { startServiceWorker } from './lib/registerServiceWorker';
import './index.css';

// Capture the browser console and uncaught errors into the in-app Debug buffer
// before anything renders, so an early startup failure is still pasteable later.
installConsoleBuffer({ errorTarget: window, now: () => Date.now() });

// Remember when this device first ran this version: the Game tab shows it as installed/updated.
recordRun(pageStorage(), APP_VERSION, Date.now());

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
