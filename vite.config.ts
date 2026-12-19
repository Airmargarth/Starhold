import { defineConfig } from 'vite';

// In development, the client runs on Vite (port 5173) and the game server on port 2567.
// Vite forwards the WebSocket at /ws to the game server, so the client code is the same in dev and production.
export default defineConfig({
  server: {
    host: true,
    proxy: { '/ws': { target: 'ws://localhost:2567', ws: true } },
  },
  build: { outDir: 'dist' },
});
