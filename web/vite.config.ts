import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function stampServiceWorkerPlugin(): Plugin {
  return {
    name: 'stamp-service-worker',
    closeBundle() {
      const swPath = path.resolve(process.cwd(), 'dist', 'sw.js');
      if (fs.existsSync(swPath)) {
        const buildId = Date.now().toString(36);
        const content = fs.readFileSync(swPath, 'utf8');
        fs.writeFileSync(swPath, content.replaceAll('__BUILD_ID__', buildId), 'utf8');
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), stampServiceWorkerPlugin()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
