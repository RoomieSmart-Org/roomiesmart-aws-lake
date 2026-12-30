import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api/v1/auth': {
        target: 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/properties': {
        target: 'http://localhost:8084',
        changeOrigin: true,
      },
      '/api/v1/billing': {
        target: 'http://localhost:8085',
        changeOrigin: true,
      },
      '/graphql': {
        target: 'http://localhost:8085',
        changeOrigin: true,
      },
      '/api/v1/iot': {
        target: 'http://localhost:8081',
        changeOrigin: true,
      },
    },
  },
});
