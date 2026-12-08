import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AppLockGate } from './components/AppLockGate';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppLockGate>
      <App />
    </AppLockGate>
  </React.StrictMode>,
);

if (
  import.meta.env.PROD &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  !(window as unknown as { Cypress?: unknown }).Cypress
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // Registration failure must never interrupt app startup
    });
  });
}
