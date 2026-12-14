// Studio engine: fixed cameras, render modes, contact-sheet capture, measurements, GLB export.
// @node: F2.2
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildModel } from './build-model.js';

export const VIEW_NAMES = [
  'front', 'back', 'left', 'right', 'top', 'bottom',
  'front_45', 'back_45', 'left_45', 'right_45', 'high', 'low',
];
const ORTHO = new Set(['front', 'back', 'left', 'right', 'top', 'bottom']);
export const MODE_NAMES = ['clay', 'silhouette', 'edges'];

export function createStudio(canvas, tilePx = 384) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(tilePx, tilePx, false);

  const scene = new THREE.Scene();
  const grid = new THREE.GridHelper(6, 12, 0x000000, 0x888888);
  scene.add(grid);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(3, 6, 4);
  scene.add(sun);

  const materials = {
    clay: new THREE.MeshStandardMaterial({ color: 0xb0b0b0, roughness: 1, metalness: 0 }),
    silhouette: new THREE.MeshBasicMaterial({ color: 0x000000 }),
    edges: new THREE.MeshBasicMaterial({ color: 0x000000, wireframe: true }),
  };

  let group = null;
  let currentModel = null;

  function loadModel(model) {
    if (group) {
      scene.remove(group);
      group.traverse((o) => o.geometry?.dispose());
    }
    currentModel = structuredClone(model);
    group = buildModel(currentModel, materials.clay);
    scene.add(group);
  }

  function bounds() {
    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    return { box, size, center };
  }

  function makeCamera(view) {
    const { size, center } = bounds();
    const span = Math.max(size.x, size.y, size.z, 0.5);
    const dist = span * 3;
    const c = center;
    let pos;
    let up = new THREE.Vector3(0, 1, 0);
    const d45 = dist * Math.SQRT1_2;
    switch (view) {
      case 'front': pos = [c.x, c.y, c.z + dist]; break;
      case 'back': pos = [c.x, c.y, c.z - dist]; break;
      case 'right': pos = [c.x + dist, c.y, c.z]; break;
      case 'left': pos = [c.x - dist, c.y, c.z]; break;
      case 'top': pos = [c.x, c.y + dist, c.z]; up = new THREE.Vector3(0, 0, -1); break;
      case 'bottom': pos = [c.x, c.y - dist, c.z]; up = new THREE.Vector3(0, 0, 1); break;
      case 'front_45': pos = [c.x + d45, c.y + span * 0.3, c.z + d45]; break;
      case 'back_45': pos = [c.x - d45, c.y + span * 0.3, c.z - d45]; break;
      case 'left_45': pos = [c.x - d45, c.y + span * 0.3, c.z + d45]; break;
      case 'right_45': pos = [c.x + d45, c.y + span * 0.3, c.z - d45]; break;
      case 'high': pos = [c.x, c.y + dist * 0.75, c.z + dist * 0.65]; break;
      case 'low': pos = [c.x, c.y - dist * 0.45, c.z + dist * 0.9]; break;
      default: throw new Error(`unknown view "${view}"`);
    }
    let cam;
    let span2 = null;
    if (ORTHO.has(view)) {
      const half = (span / 2) * 1.25;
      span2 = half * 2;
      cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, dist * 4);
    } else {
      cam = new THREE.PerspectiveCamera(35, 1, 0.01, dist * 6);
    }
    cam.up.copy(up);
    cam.position.set(...pos);
    cam.lookAt(c);
    cam.updateProjectionMatrix();
    return { cam, orthoSpan: span2 };
  }

  function applyMode(mode) {
    if (!materials[mode]) throw new Error(`unknown mode "${mode}"`);
    group.traverse((o) => { if (o.isMesh) o.material = materials[mode]; });
    scene.background = new THREE.Color(mode === 'clay' ? 0xf0f0f0 : 0xffffff);
    grid.visible = mode !== 'silhouette';
  }

  function render(view, mode) {
    if (!group) throw new Error('no model loaded');
    applyMode(mode);
    const { cam, orthoSpan } = makeCamera(view);
    renderer.render(scene, cam);
    return orthoSpan;
  }

  /** Renders all view x mode tiles into one labeled PNG data URL. */
  function captureGrid({ views, modes, columns = 4 }) {
    const tiles = [];
    for (const mode of modes) for (const view of views) tiles.push({ view, mode });
    const cols = Math.min(columns, tiles.length);
    const rows = Math.ceil(tiles.length / cols);
    const out = document.createElement('canvas');
    out.width = cols * tilePx;
    out.height = rows * tilePx;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, out.width, out.height);
    tiles.forEach((t, i) => {
      const x = (i % cols) * tilePx;
      const y = Math.floor(i / cols) * tilePx;
      const span = render(t.view, t.mode);
      ctx.drawImage(canvas, x, y, tilePx, tilePx);
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, tilePx - 2, tilePx - 2);
      const label = `${t.view} | ${t.mode}${span ? ` | span ${span.toFixed(2)}u` : ' | perspective'}`;
      ctx.font = '14px monospace';
      const w = ctx.measureText(label).width + 10;
      ctx.fillStyle = '#fff';
      ctx.fillRect(x + 4, y + 4, w, 20);
      ctx.strokeRect(x + 4, y + 4, w, 20);
      ctx.fillStyle = '#000';
      ctx.fillText(label, x + 9, y + 19);
    });
    return { dataUrl: out.toDataURL('image/png'), cols, rows, tiles };
  }

  /** Signed volume of a closed indexed mesh. Negative means faces point inward. */
  function signedVolume(geometry) {
    const p = geometry.attributes.position;
    const idx = geometry.index;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    let vol = 0;
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(p, idx.getX(i));
      b.fromBufferAttribute(p, idx.getX(i + 1));
      c.fromBufferAttribute(p, idx.getX(i + 2));
      vol += a.dot(b.cross(c)) / 6;
    }
    return vol;
  }

  const r4 = (n) => Math.round(n * 1e4) / 1e4;

  /** Numbers the brain can read without looking at pixels. */
  function measure() {
    const { box, size } = bounds();
    const parts = [];
    group.children.forEach((mesh) => {
      const b = new THREE.Box3().setFromObject(mesh);
      const s = b.getSize(new THREE.Vector3());
      parts.push({
        id: mesh.name,
        y_min: r4(b.min.y), y_max: r4(b.max.y),
        width_x: r4(s.x), depth_z: r4(s.z), height: r4(s.y),
        triangles: mesh.geometry.index.count / 3,
        signed_volume: r4(signedVolume(mesh.geometry)),
      });
    });
    return {
      model_name: currentModel.name,
      overall: {
        width_x: r4(size.x), height_y: r4(size.y), depth_z: r4(size.z),
        height_to_width: r4(size.y / Math.max(size.x, 1e-6)),
        min: [r4(box.min.x), r4(box.min.y), r4(box.min.z)],
        max: [r4(box.max.x), r4(box.max.y), r4(box.max.z)],
      },
      parts,
      reference: null,
      note: 'No reference photo is attached yet, so there are no error numbers. Step 1 reports model size only.',
    };
  }

  /** Exports the model (not grid or lights) as binary GLB. Returns an ArrayBuffer. */
  function exportGLB() {
    applyMode('clay');
    return new Promise((resolve, reject) => {
      new GLTFExporter().parse(group, resolve, reject, { binary: true });
    });
  }

  return { loadModel, render, captureGrid, measure, exportGLB, materials };
}
