import * as THREE from 'three';
import { islandHeight, ISLAND_SIZE } from './islandHeight.js';

// Grid mesh of the island plus a float heightmap of the same footprint,
// which the water uses for shore depth (wave damping, shallow colour, foam).
export function buildTerrain(segments = 384, mapSize = 256) {
  const row = segments + 1;
  const step = ISLAND_SIZE / segments;
  const half = ISLAND_SIZE / 2;
  const h = new Float32Array(row * row);
  for (let j = 0; j < row; j++) for (let i = 0; i < row; i++) h[j * row + i] = islandHeight(-half + i * step, -half + j * step);
  // drop the deep seabed: below ~34 m the view through the water keeps <5% of it, so it
  // was shading most of the screen in wide shots for nothing
  const remap = new Int32Array(row * row).fill(-1);
  const used = [];
  const index = [];
  const vert = (v) => {
    if (remap[v] < 0) { remap[v] = used.length; used.push(v); }
    return remap[v];
  };
  const tri = (a, b, c) => {
    if (Math.max(h[a], h[b], h[c]) > -34) index.push(vert(a), vert(b), vert(c));
  };
  for (let j = 0; j < segments; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * row + i, b = a + row, c = b + 1, d = a + 1;
      tri(a, b, d);
      tri(b, c, d);
    }
  }
  const xyz = new Float32Array(used.length * 3);
  const uv = new Float32Array(used.length * 2);
  for (let k = 0; k < used.length; k++) {
    const v = used[k], i = v % row, j = (v - i) / row;
    xyz[k * 3] = -half + i * step;
    xyz[k * 3 + 1] = h[v];
    xyz[k * 3 + 2] = -half + j * step;
    uv[k * 2] = i / segments;
    uv[k * 2 + 1] = 1 - j / segments;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const data = new Float32Array(mapSize * mapSize);
  for (let j = 0; j < mapSize; j++) {
    for (let i = 0; i < mapSize; i++) {
      const x = ((i + 0.5) / mapSize - 0.5) * ISLAND_SIZE;
      const z = ((j + 0.5) / mapSize - 0.5) * ISLAND_SIZE;
      data[j * mapSize + i] = islandHeight(x, z);
    }
  }
  const heightMap = new THREE.DataTexture(data, mapSize, mapSize, THREE.RedFormat, THREE.FloatType);
  heightMap.minFilter = heightMap.magFilter = THREE.LinearFilter;
  heightMap.wrapS = heightMap.wrapT = THREE.ClampToEdgeWrapping;
  heightMap.needsUpdate = true;

  return { geometry: geo, heightMap };
}
