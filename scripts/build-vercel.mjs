import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');
const publicDir = path.join(rootDir, 'public');

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

const indexSrc = path.join(rootDir, 'index.html');
if (!fs.existsSync(indexSrc)) {
  console.error('Build error: index.html not found at repository root.');
  process.exit(1);
}
fs.copyFileSync(indexSrc, path.join(distDir, 'index.html'));

// Copy everything inside public/ to dist/ root (matching Vite behavior:
// public/data/manifest.json -> dist/data/manifest.json,
// public/files/* -> dist/files/*).
if (fs.existsSync(publicDir)) {
  fs.cpSync(publicDir, distDir, { recursive: true, force: true });
}

// Also support legacy root-level data/ or files/ folders if present.
for (const folder of ['data', 'files']) {
  const srcFolder = path.join(rootDir, folder);
  if (fs.existsSync(srcFolder)) {
    fs.cpSync(srcFolder, path.join(distDir, folder), { recursive: true, force: true });
  }
}

console.log('Study Hub static build complete -> dist/');
