import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PyBotIde } from '../App';
import { browserShell } from './browser';
import { openLibrary } from './openLibrary';

function mountIde(): void {
  const container =
    document.getElementById('root') ?? document.body.appendChild(document.createElement('div'));
  const opening = openLibrary(typeof indexedDB === 'undefined' ? undefined : indexedDB);
  createRoot(container).render(
    <StrictMode>
      <PyBotIde opening={opening} shell={browserShell} />
    </StrictMode>
  );
}

mountIde();
