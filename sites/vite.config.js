import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export default defineConfig({
  plugins: [react(), {
    name: 'offline-screen-assets',
    generateBundle(_options, bundle) {
      const assets = JSON.stringify(Object.keys(bundle).filter((name) => /\.(?:js|css)$/.test(name)).sort());
      const revision = createHash('sha256').update(assets).digest('hex').slice(0, 16);
      this.emitFile({ type: 'asset', fileName: 'offline-assets.json', source: assets });
      // A new set of hashed chunks must also change the worker script, otherwise an existing
      // installation would never precache tools that the person hasn't opened in the new build.
      this.emitFile({ type: 'asset', fileName: 'sw.js', source:
        readFileSync(new URL('./public/sw.js', import.meta.url), 'utf8').replace('__BUILD_ID__', revision),
      });
    },
  }],
  server: {
    port: 5173,
    proxy: {
      // Local API (server/dev-server.mjs). Later this points at the Lambda Function URL.
      '/api': 'http://127.0.0.1:8787',
    },
  },
});
