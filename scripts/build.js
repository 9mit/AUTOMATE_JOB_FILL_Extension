import { build } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { chromiumUtf8Plugin, validateAndSanitizeDist } from './chromiumUtf8.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

async function buildAll() {
  console.log('[BUILD] Starting AutoFillBot extension build...');

  // 1. Build Pages (popup.html and dashboard.html)
  console.log('\n[1/3] Building Popup and Dashboard pages...');
  await build({
    configFile: false,
    root: rootDir,
    plugins: [react(), chromiumUtf8Plugin()],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'src'),
      },
    },
    build: {
      outDir: path.resolve(rootDir, 'dist'),
      emptyOutDir: true,
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        input: {
          popup: path.resolve(rootDir, 'popup.html'),
          dashboard: path.resolve(rootDir, 'dashboard.html'),
        },
        output: {
          entryFileNames: 'assets/[name].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name].[ext]',
        },
      },
    },
  });

  // 2. Build Background Service Worker
  console.log('\n[2/3] Building Background Service Worker...');
  await build({
    configFile: false,
    root: rootDir,
    plugins: [chromiumUtf8Plugin()],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'src'),
      },
    },
    build: {
      outDir: path.resolve(rootDir, 'dist'),
      emptyOutDir: false,
      lib: {
        entry: path.resolve(rootDir, 'src/background/index.ts'),
        name: 'AutoFillBotBackground',
        formats: ['es'],
        fileName: () => 'background.js',
      },
      rollupOptions: {
        output: {
          codeSplitting: false,
        },
      },
    },
  });

  // 3. Build Content Script (IIFE format so it runs directly in isolated world without ES module loader errors)
  console.log('\n[3/3] Building Content Script...');
  await build({
    configFile: false,
    root: rootDir,
    plugins: [chromiumUtf8Plugin()],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'src'),
      },
    },
    build: {
      outDir: path.resolve(rootDir, 'dist'),
      emptyOutDir: false,
      chunkSizeWarningLimit: 1200,
      lib: {
        entry: path.resolve(rootDir, 'src/content/index.ts'),
        name: 'AutoFillBotContentScript',
        formats: ['iife'],
        fileName: () => 'contentScript.js',
      },
      rollupOptions: {
        output: {
          codeSplitting: false,
          extend: true,
        },
      },
    },
  });

  // 4. Copy manifest.json & assets
  console.log('\n[4/4] Copying Manifest and static assets to dist...');
  fs.copyFileSync(
    path.resolve(rootDir, 'manifest.json'),
    path.resolve(rootDir, 'dist/manifest.json')
  );

  // Copy icons
  const iconsDir = path.resolve(rootDir, 'public/icons');
  const distIconsDir = path.resolve(rootDir, 'dist/icons');
  if (fs.existsSync(iconsDir)) {
    if (!fs.existsSync(distIconsDir)) {
      fs.mkdirSync(distIconsDir, { recursive: true });
    }
    const files = fs.readdirSync(iconsDir);
    for (const file of files) {
      fs.copyFileSync(path.join(iconsDir, file), path.join(distIconsDir, file));
    }
  }

  // Copy images
  const imagesDir = path.resolve(rootDir, 'public/images');
  const distImagesDir = path.resolve(rootDir, 'dist/images');
  if (fs.existsSync(imagesDir)) {
    if (!fs.existsSync(distImagesDir)) {
      fs.mkdirSync(distImagesDir, { recursive: true });
    }
    const files = fs.readdirSync(imagesDir);
    for (const file of files) {
      fs.copyFileSync(path.join(imagesDir, file), path.join(distImagesDir, file));
    }
  }

  // Copy PDF.js worker to assets
  const pdfWorkerSource = path.resolve(rootDir, 'node_modules/pdfjs-dist/build/pdf.worker.mjs');
  const distAssetsDir = path.resolve(rootDir, 'dist/assets');
  if (fs.existsSync(pdfWorkerSource)) {
    if (!fs.existsSync(distAssetsDir)) {
      fs.mkdirSync(distAssetsDir, { recursive: true });
    }
    fs.copyFileSync(pdfWorkerSource, path.join(distAssetsDir, 'pdf.worker.mjs'));
    console.log('Copied pdf.worker.mjs to dist/assets/');
  }

  // 5. Chromium UTF-8 compliance validation & sanitization
  console.log('\n[5/5] Validating & guaranteeing Chromium UTF-8 compliance across all dist files...');
  const { totalFilesChecked, sanitizedCount } = validateAndSanitizeDist(path.resolve(rootDir, 'dist'));
  console.log(`[UTF-8 CHECK] Verified ${totalFilesChecked} files (${sanitizedCount} auto-sanitized). All files 100% Chromium UTF-8 compliant.`);

  console.log('\n[SUCCESS] AutoFillBot extension build completed successfully. Unpacked extension ready at dist/\n');
}

buildAll().catch((err) => {
  console.error('[ERROR] Build failed:', err);
  process.exit(1);
});
