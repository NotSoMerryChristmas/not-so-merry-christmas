import { defineConfig } from 'vite';

export default defineConfig({
  build: { outDir: 'dist/app' },
  server: {
    // Development only: forward the same-origin Socket.IO path to the local
    // lobby server (`pnpm --filter @nsmc/server dev`, loopback port 3001).
    proxy: { '/socket.io': { target: 'http://127.0.0.1:3001', ws: true } },
  },
});
