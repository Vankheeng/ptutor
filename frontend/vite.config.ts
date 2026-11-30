import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        configure(proxy) {
          // The browser talks to Vite on the same origin; its Origin must not be checked as a backend CORS origin.
          proxy.on('proxyReq', (request) => request.removeHeader('origin'));
        }
      }
    }
  }
});
