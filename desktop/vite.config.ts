import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
export default defineConfig({
  root: resolve(root, 'desktop'),
  plugins: [react()],
  define: { __VAULTLEDGER_MACOS__: process.platform === 'darwin' },
  clearScreen: false,
  resolve: {
    alias: [
      { find: 'next/link', replacement: resolve(root, 'desktop/src/compat/link.tsx') },
      { find: 'next/navigation', replacement: resolve(root, 'desktop/src/compat/navigation.ts') },
      { find: '@', replacement: resolve(root, 'src') },
    ],
  },
  server: {
    port: 1420,
    strictPort: true,
    host: '127.0.0.1',
    watch: { ignored: ['**/src-tauri/**'] },
  },
  build: {
    outDir: resolve(root, 'desktop/dist'),
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
  },
});
