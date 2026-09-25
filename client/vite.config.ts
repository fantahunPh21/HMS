import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// PWA config per the guide's Section 2: installable and offline-capable in
// any modern browser, so registration/OPD/pharmacy/billing keep working
// through a power/connectivity outage.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // App-shell + static assets only here; module data itself lives in
        // IndexedDB via Dexie (src/lib/db.ts) and the sync layer, not the
        // service worker cache.
        globPatterns: ['**/*.{js,css,html}'],
      },
      manifest: {
        name: 'HMS — Hospital Management System',
        short_name: 'HMS',
        description: 'Offline-first hospital management system',
        theme_color: '#0f4c81',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        // TODO: add real icon assets (192x192, 512x512) before first deploy.
        icons: [],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
    testTimeout: 20000,
    fileParallelism: false,
  },
});
