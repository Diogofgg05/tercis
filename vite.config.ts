import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { platform } from 'node:os';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    watch: {
      // Native watching can fail with EBUSY while Windows scans new assets.
      usePolling: platform() === 'win32',
      interval: 300,
      ignored: ['**/.tools.local/**', '**/output/**'],
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
        },
      },
    },
  },
});
