import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { validateAndSanitizeDist } from './chromiumUtf8.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.resolve(rootDir, 'dist');
const zipOutDir = path.resolve(rootDir, 'release');

async function packageExtension() {
  console.log('[PACKAGE] Packaging AutoFillBot for browser store distribution...');

  if (!fs.existsSync(distDir)) {
    console.log('[PACKAGE] dist/ does not exist. Running build first...');
    execSync('node scripts/build.js', { cwd: rootDir, stdio: 'inherit' });
  } else {
    // Ensure dist is validated and compliant before packaging
    validateAndSanitizeDist(distDir);
  }

  if (!fs.existsSync(zipOutDir)) {
    fs.mkdirSync(zipOutDir, { recursive: true });
  }

  const pkg = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'package.json'), 'utf-8'));
  const version = pkg.version || '1.0.0';
  const chromeZipName = `autofillbot-chrome-v${version}.zip`;
  const chromeZipPath = path.resolve(zipOutDir, chromeZipName);

  if (fs.existsSync(chromeZipPath)) {
    fs.unlinkSync(chromeZipPath);
  }

  // 1. Chrome / Edge package
  console.log(`[PACKAGE] Compressing dist/ into ${chromeZipName}...`);
  try {
    const psCmd = `powershell -Command "Compress-Archive -Path '${distDir}\\*' -DestinationPath '${chromeZipPath}' -Force"`;
    execSync(psCmd, { stdio: 'inherit' });
    console.log(`[SUCCESS] Created Chrome/Edge package: ${chromeZipPath}`);
  } catch (err) {
    console.error('[ERROR] Failed to package Chrome zip:', err);
  }

  // 2. Firefox Add-ons package
  const firefoxZipName = `autofillbot-firefox-v${version}.zip`;
  const firefoxZipPath = path.resolve(zipOutDir, firefoxZipName);
  if (fs.existsSync(firefoxZipPath)) {
    fs.unlinkSync(firefoxZipPath);
  }

  const firefoxStagingDir = path.resolve(zipOutDir, 'firefox-staging');
  if (fs.existsSync(firefoxStagingDir)) {
    fs.rmSync(firefoxStagingDir, { recursive: true, force: true });
  }
  fs.cpSync(distDir, firefoxStagingDir, { recursive: true });

  // Update manifest for Gecko MV3 event page compatibility
  const ffManifestPath = path.join(firefoxStagingDir, 'manifest.json');
  const ffManifest = JSON.parse(fs.readFileSync(ffManifestPath, 'utf-8'));
  ffManifest.background = {
    scripts: ['background.js'],
    type: 'module',
  };
  fs.writeFileSync(ffManifestPath, JSON.stringify(ffManifest, null, 2), 'utf-8');

  console.log(`[PACKAGE] Compressing Firefox staging into ${firefoxZipName}...`);
  try {
    const psCmd = `powershell -Command "Compress-Archive -Path '${firefoxStagingDir}\\*' -DestinationPath '${firefoxZipPath}' -Force"`;
    execSync(psCmd, { stdio: 'inherit' });
    console.log(`[SUCCESS] Created Firefox Add-ons package: ${firefoxZipPath}`);
  } catch (err) {
    console.error('[ERROR] Failed to package Firefox zip:', err);
  } finally {
    if (fs.existsSync(firefoxStagingDir)) {
      fs.rmSync(firefoxStagingDir, { recursive: true, force: true });
    }
  }
}

packageExtension();

