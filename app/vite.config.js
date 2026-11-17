import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Local API (server/dev-server.mjs). Later this points at the Lambda Function URL.
      '/api': 'http://127.0.0.1:8787',
    },
  },
});
