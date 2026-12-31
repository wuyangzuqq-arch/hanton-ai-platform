import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:18800',
      '/llm': 'http://127.0.0.1:18800',
      '/mcp': 'http://127.0.0.1:18800',
      '/health': 'http://127.0.0.1:18800',
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
