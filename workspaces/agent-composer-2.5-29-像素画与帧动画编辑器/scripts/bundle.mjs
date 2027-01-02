import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = path.join(root, 'PixelForge.html');

if (!fs.existsSync(htmlPath)) {
  console.error('PixelForge.html not found');
  process.exit(1);
}
console.log('PixelForge.html is self-contained; bundle step is a no-op.');