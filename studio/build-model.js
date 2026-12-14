// Turns model.json into three.js objects. Loft = stacked slices (rings) with optional twist.
// @node: F2.1
import * as THREE from 'three';

/** Builds a closed, capped mesh geometry for one loft part. */
export function buildLoftGeometry(part) {
  const sides = part.sides;
  const slices = part.slices;
  const positions = [];
  const indices = [];

  for (const s of slices) {
    const twist = ((s.twist ?? 0) * Math.PI) / 180;
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2 + twist;
      positions.push((Math.cos(a) * s.w) / 2, s.y, (Math.sin(a) * s.d) / 2);
    }
  }
  // Side walls, wound so faces point outward (slices go bottom to top).
  for (let i = 0; i < slices.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const a = i * sides + k;
      const b = i * sides + ((k + 1) % sides);
      const c = (i + 1) * sides + k;
      const d = (i + 1) * sides + ((k + 1) % sides);
      indices.push(a, c, b, b, c, d);
    }
  }
  // Caps: a center vertex per end, fanned to the ring.
  const addCap = (ringStart, y, top) => {
    const center = positions.length / 3;
    positions.push(0, y, 0);
    for (let k = 0; k < sides; k++) {
      const a = ringStart + k;
      const b = ringStart + ((k + 1) % sides);
      if (top) indices.push(center, b, a);
      else indices.push(center, a, b);
    }
  };
  addCap(0, slices[0].y, false);
  addCap((slices.length - 1) * sides, slices[slices.length - 1].y, true);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** Builds a Group with one mesh per part. Mesh names are the part ids. */
export function buildModel(model, material) {
  const group = new THREE.Group();
  group.name = model.name || 'model';
  for (const part of model.parts) {
    if (part.type !== 'loft') throw new Error(`unsupported part type "${part.type}" in ${part.id}`);
    const mesh = new THREE.Mesh(buildLoftGeometry(part), material);
    mesh.name = part.id;
    group.add(mesh);
  }
  return group;
}
