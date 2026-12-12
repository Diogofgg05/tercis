import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { platform } from 'node:os';
import {readFile,readdir} from 'node:fs/promises';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(),{name:'cad-third-party-notices',async generateBundle(){
    this.emitFile({type:'asset',fileName:'THIRD_PARTY_NOTICES.md',source:await readFile(new URL('./THIRD_PARTY_NOTICES.md',import.meta.url),'utf8')});
    for(const name of await readdir(new URL('./docs/licenses/',import.meta.url)))this.emitFile({type:'asset',fileName:'docs/licenses/'+name,source:await readFile(new URL('./docs/licenses/'+name,import.meta.url),'utf8')});
  }}],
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
