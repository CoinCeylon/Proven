import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    nodePolyfills({ include: ['crypto', 'stream', 'buffer', 'util', 'events', 'process'], globals: { Buffer: true, process: true } }),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'maskable-icon.svg'],
      manifest: {
        name: 'Proven — Fund the progress, not the promise',
        short_name: 'Proven',
        description:
          'Milestone crowdfunding for campus clubs and student projects with Cardano escrow and private Midnight voting.',
        theme_color: '#0B0C0C',
        background_color: '#0B0C0C',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: '/maskable-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['**/cardano-*.js'],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/cardano-.*\.js$/,
            handler: 'CacheFirst',
            options: { cacheName: 'cardano-code' },
          },
          {
            urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
            },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'esnext',
    rollupOptions: {
      output: {
        // Wallet and escrow code is large: one lazy chunk, loaded when a wallet is first used.
        manualChunks(id) {
          if (/node_modules\/\.pnpm\/(@meshsdk|scalus|@cardano-sdk|@harmoniclabs|@emurgo)|contracts\/cardano/.test(id)) return 'cardano';
          return undefined;
        },
      },
    },
  },
  resolve: {
    dedupe: ['@meshsdk/core', '@meshsdk/core-cst'],
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@proven/escrow': fileURLToPath(new URL('../../contracts/cardano/src/index.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // Tests always use the mock data, even when .env.local points at a database.
    env: {
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: '',
      VITE_VOTE_SERVICE_URL: '',
      VITE_CARDANO_PROVIDER: '',
      VITE_BLOCKFROST_KEY: '',
      VITE_TEST_ACCOUNTS: 'on',
    },
    css: false,
  },
});
