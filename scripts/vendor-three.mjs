// Copies the three.js files the studio page needs into studio/vendor/.
// Run after changing the three version: npm run vendor
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'studio', 'vendor');
mkdirSync(out, { recursive: true });

const files = [
  ['node_modules/three/build/three.module.min.js', 'three.module.min.js'],
  ['node_modules/three/build/three.core.min.js', 'three.core.min.js'],
  ['node_modules/three/examples/jsm/exporters/GLTFExporter.js', 'GLTFExporter.js'],
  ['node_modules/three/LICENSE', 'THREE-LICENSE.txt'],
];
for (const [src, dst] of files) {
  copyFileSync(join(root, src), join(out, dst));
  console.log('vendored', dst);
}
