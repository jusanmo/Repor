import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function normalizeBasePath(raw?: string): string {
  if (!raw || raw === '/') return '/';
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

function lightweightPwaPlugin(basePath: string): Plugin {
  const manifest = {
    name: 'Stock & Turnos — Sala y Bodega',
    short_name: 'StockTurnos',
    description: 'Control de inventario, pedido sugerido y malla de turnos 100% offline',
    theme_color: '#0f172a',
    background_color: '#0f172a',
    display: 'standalone',
    orientation: 'portrait',
    start_url: basePath,
    scope: basePath,
    lang: 'es-CL',
    icons: [
      {
        src: `${basePath}icon-192.png`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${basePath}icon-512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
    ],
  };

  return {
    name: 'lightweight-pwa',
    apply: 'build',
    generateBundle(_, bundle) {
      const builtFiles = Object.keys(bundle)
        .filter((f) => /\.(js|css|html|svg|png|woff2)$/.test(f))
        .map((f) => `${basePath}${f}`);

      const indexUrl = `${basePath}index.html`;
      const precacheUrls = Array.from(
        new Set([
          basePath,
          indexUrl,
          `${basePath}manifest.webmanifest`,
          `${basePath}favicon.svg`,
          `${basePath}apple-touch-icon.png`,
          `${basePath}icon-192.png`,
          `${basePath}icon-512.png`,
          ...builtFiles,
        ])
      );

      this.emitFile({
        type: 'asset',
        fileName: 'manifest.webmanifest',
        source: JSON.stringify(manifest, null, 2),
      });

      const cacheVersion = `stock-turnos-${Date.now().toString(36)}`;
      const swSource = `const CACHE_NAME = ${JSON.stringify(cacheVersion)};
const INDEX_URL = ${JSON.stringify(indexUrl)};
const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(INDEX_URL, copy));
          return res;
        })
        .catch(() => caches.match(INDEX_URL))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return res;
      });
    })
  );
});
`;

      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: swSource,
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const basePath = normalizeBasePath(env.VITE_BASE_PATH);
  return {
    base: basePath,
    plugins: [react(), tailwindcss(), lightweightPwaPlugin(basePath)],
  };
});
