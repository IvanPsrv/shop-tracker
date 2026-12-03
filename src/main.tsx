import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/archivo/wdth.css';
import './styles.css';
import { App } from './App';

// Updates: neue Version wird im Hintergrund geladen und die App lädt sich dann selbst neu.
// Zusätzlich bei jedem Zurückholen der App (iOS hält Homescreen-Apps lange im Speicher) und stündlich prüfen.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => { if (navigator.onLine) reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 60 * 60 * 1000);
  },
});

// iOS zeigt den „gedrückt“-Zustand (:active) von Knöpfen nur an, wenn irgendwo ein touchstart-Listener hängt
document.addEventListener('touchstart', () => {}, { passive: true });

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
