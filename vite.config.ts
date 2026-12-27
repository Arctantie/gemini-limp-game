import { defineConfig, type Plugin } from 'vite';
// @ts-expect-error -- plain ESM JS module shared with server.js
import { attachRoomRelay } from './relay.js';

function devRoomRelayPlugin(): Plugin {
  return {
    name: 'aviv-showdown-dev-room-relay',
    configureServer(server) {
      if (server.httpServer) {
        attachRoomRelay(server.httpServer);
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [devRoomRelayPlugin()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
});
