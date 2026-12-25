import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { createAiProxyMiddleware } from './server/aiProxy.mjs';

const aiProxyPlugin = {
  name: 'tankcraft-ai-proxy',
  configureServer(server: { middlewares: { use: (handler: ReturnType<typeof createAiProxyMiddleware>) => void } }) {
    server.middlewares.use(createAiProxyMiddleware());
  },
  configurePreviewServer(server: { middlewares: { use: (handler: ReturnType<typeof createAiProxyMiddleware>) => void } }) {
    server.middlewares.use(createAiProxyMiddleware());
  },
};

export default defineConfig({
  plugins: [react(), aiProxyPlugin],
  server: {
    host: '0.0.0.0',
    port: 3000,
    // The chat preview host for this VM, plus local access. Do not use a wildcard.
    allowedHosts: ['qq6b8mf6x2-3000.agent37.app', 'localhost', '127.0.0.1'],
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: ['qq6b8mf6x2-3000.agent37.app', 'localhost', '127.0.0.1'],
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'server/**/*.test.mjs'],
  },
});
