// Page wiring and the window.studio API that the pipeline (Playwright) calls.
// @node: F2.3
import { createStudio, VIEW_NAMES } from './studio.js';

const $ = (id) => document.getElementById(id);
const out = $('out');
const studio = createStudio($('view'), 384);
let currentView = 'front';

function show(text) { out.textContent = text; }

function download(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function bufferToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function draw() {
  try { studio.render(currentView, $('mode').value); } catch (e) { show(String(e.message)); }
}

for (const v of VIEW_NAMES) {
  const b = document.createElement('button');
  b.textContent = v;
  b.addEventListener('click', () => { currentView = v; draw(); });
  $('views').append(b);
}
$('mode').addEventListener('change', draw);

$('load').addEventListener('click', () => {
  try {
    studio.loadModel(JSON.parse($('json').value));
    draw();
    show('model loaded');
  } catch (e) { show(`load failed: ${e.message}`); }
});

$('capture').addEventListener('click', () => {
  const res = studio.captureGrid({ views: VIEW_NAMES.slice(0, 8), modes: ['clay', 'silhouette'] });
  fetch(res.dataUrl).then((r) => r.blob()).then((b) => download('grid.png', b));
  show(`captured ${res.tiles.length} tiles`);
  draw();
});

$('measure').addEventListener('click', () => show(JSON.stringify(studio.measure(), null, 2)));

$('export').addEventListener('click', async () => {
  try {
    const buf = await studio.exportGLB();
    download('model.glb', new Blob([buf], { type: 'model/gltf-binary' }));
    show(`exported ${buf.byteLength} bytes`);
  } catch (e) { show(`export failed: ${e.message}`); }
  draw();
});

// Used by pipeline/run-round.mjs. Returns plain JSON-safe values only.
window.studio = {
  loadModel: (m) => { studio.loadModel(m); draw(); },
  captureGrid: (opts) => studio.captureGrid(opts),
  measure: () => studio.measure(),
  exportGLB: async () => bufferToBase64(await studio.exportGLB()),
};

fetch('../model/model.json')
  .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`model.json HTTP ${r.status}`))))
  .then((m) => { $('json').value = JSON.stringify(m, null, 2); studio.loadModel(m); draw(); window.studioReady = true; })
  .catch((e) => { show(`startup failed: ${e.message}`); window.studioError = e.message; });
