import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PyBotIde } from '../App';

function mountIde(): void {
  const container =
    document.getElementById('root') ?? document.body.appendChild(document.createElement('div'));
  createRoot(container).render(
    <StrictMode>
      <PyBotIde />
    </StrictMode>
  );
}

mountIde();
