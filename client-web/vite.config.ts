import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// El cliente compila directamente las fuentes TypeScript del motor y de los bots (monorepo sin paso de build).
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@engine': fileURLToPath(new URL('../shared-engine/src/index.ts', import.meta.url)),
      '@bots': fileURLToPath(new URL('../bots/src/bot.ts', import.meta.url)),
      '@protocol': fileURLToPath(new URL('../server/src/protocol.ts', import.meta.url)),
    },
  },
  server: { fs: { allow: ['..'] } },
  build: { chunkSizeWarningLimit: 1200 },
});
