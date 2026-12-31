
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import typegpu from 'unplugin-typegpu/vite';

// https://vitejs.dev/config/
export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, '.'),
    },
  },
  plugins: [typegpu({ include: /components\/vendor\/shadercn\/.*\.[jt]sx?$/ }), react()],
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: [
        'services/streamDeckProtocol.ts',
        'services/streamDeckCommands.ts',
        'services/streamDeckAuthentication.ts',
        'utils/playback.ts',
        'services/db.ts',
        'services/subsonicService.ts',
        'services/autoEqService.ts',
        'services/streamDeckArtwork.ts',
        'electron/ipc.ts',
        'electron/settingsStore.ts',
        'electron/safeStorageCipher.ts',
        'platform/desktop.ts',
        'playback/desktopProtocol.ts',
        'context/storeQueueLogic.ts',
      ],
      thresholds: {
        lines: 50,
        functions: 45,
        statements: 45,
        branches: 35,
      },
    },
  },
  build: {
    // The mini-player is a separate always-on-top window. Both HTML entries
    // are emitted side-by-side and served by the custom app:// protocol.
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        miniPlayer: resolve(import.meta.dirname, 'mini-player.html'),
      },
    },
    // hls.js is lazy-loaded only for browser-managed .m3u8 radio streams.
    // Its isolated async chunk is slightly above Vite's default 500 kB warning budget.
    chunkSizeWarningLimit: 600,
    // Release CI writes maps without a sourceMappingURL comment, uploads them
    // to Sentry for crash-report stack traces, and deletes them before
    // packaging (scripts/sentrySourcemaps.mjs). They are never shipped.
    sourcemap: process.env.NEBULA_SOURCEMAPS === '1' ? 'hidden' : false,
  },
  server: {
    port: 3000,
  },
});
