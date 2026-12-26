import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { chromiumUtf8Plugin } from './scripts/chromiumUtf8.js';

export default defineConfig({
  plugins: [react(), chromiumUtf8Plugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        popup: path.resolve(__dirname, 'popup.html'),
        dashboard: path.resolve(__dirname, 'dashboard.html'),
      },
      output: {
        entryFileNames: 'assets/[name].js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name].[ext]',
      },
    },
  },
});
