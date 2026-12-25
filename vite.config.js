import { defineConfig, loadEnv } from 'vite';
import { ttsPlugin } from './scripts/tts-server.mjs';
import { photoSavePlugin } from './scripts/photo-save.mjs';

export default defineConfig(({ mode }) => {
  // Server-only: OPENAI_API_KEY from .env is never exposed to the browser
  // (only VITE_* variables are).
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [ttsPlugin({ apiKey: env.OPENAI_API_KEY }), photoSavePlugin()],
    // index.html boots main.js with a top-level await.
    build: { target: 'es2022' },
    server: {
      host: true,
      port: 5173,
      strictPort: true,
      watch: {
        // Freshly cached voice clips must not trigger a reload.
        ignored: ['**/public/tts/**'],
        // Desktop/iCloud (and some editors) write files in chunks. Without
        // this, Vite transforms a half-written module and the browser gets
        // "does not provide an export named ..." or a syntax overlay.
        awaitWriteFinish: {
          stabilityThreshold: 300,
          pollInterval: 80,
        },
      },
    },
  };
});
