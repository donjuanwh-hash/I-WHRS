import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import 'leaflet/dist/leaflet.css';
import { registerSW } from 'virtual:pwa-register';

// In development mode, unregister any previously cached Service Worker so PC/mobile always load latest UI
if (import.meta.env.DEV) {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(async (regs) => {
      if (regs.length > 0) {
        await Promise.all(regs.map((r) => r.unregister()));
        if (typeof caches !== 'undefined') {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        try {
          if (!sessionStorage.getItem('whu_dev_sw_cleared')) {
            sessionStorage.setItem('whu_dev_sw_cleared', '1');
            window.location.reload();
          }
        } catch {}
      }
    }).catch(() => {});
  }
} else {
  // Register PWA Service Worker with proactive update checks for smartphones
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      console.log('[PWA] New version detected, activating update...');
      updateSW(true).catch(() => {});
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;

      const triggerUpdate = () => {
        registration.update().catch(() => {});
      };

      // Check immediately and whenever user returns to the app on smartphone
      triggerUpdate();
      window.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          triggerUpdate();
        }
      });
      window.addEventListener('focus', triggerUpdate);
      window.addEventListener('online', triggerUpdate);

      // Periodic check every 5 minutes for long-running patrol sessions
      window.setInterval(triggerUpdate, 5 * 60 * 1000);
    },
    onOfflineReady() {
      console.log('[PWA] Wildlife Hazard Patrol app ready for offline work.');
    },
  });

  // Reload once when a new Service Worker takes control so smartphones never stay on stale JS bundles
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      try {
        const lastReload = Number(sessionStorage.getItem('whu_sw_last_reload') || '0');
        if (Date.now() - lastReload < 15000) return;
        sessionStorage.setItem('whu_sw_last_reload', String(Date.now()));
      } catch {}
      refreshing = true;
      window.location.reload();
    });
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
