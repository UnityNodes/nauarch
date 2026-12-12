import { fbm, ridged } from './noise.js';

// Nauarch: "Brine Reach", a basalt headland and sea stacks round deep water.
// Replaces Ultra Water's demo island; terrain mesh and shore heightmap share it.
export let ISLAND_SIZE = 2400;
export let TERRAIN_SEGMENTS = 384;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const DEEP = -48;
const SHELF = -16;

const HEADLAND = { x: -80, z: -70, rx: 600, rz: 230 };
const STACKS = [
  { x: -360, z: 430, r: 46, h: 58 },
  { x: -470, z: 320, r: 60, h: 44 },
  { x: 330, z: 400, r: 52, h: 64 },
  { x: 480, z: 270, r: 70, h: 40 },
];

function headlandMass(x, z) {
  const warp = fbm(x * 0.0035 + 3.1, z * 0.0035 - 7.7, 4, 5);
  const dx = (x - HEADLAND.x - 70 * warp) / HEADLAND.rx;
  const dz = (z - HEADLAND.z + 55 * warp) / HEADLAND.rz;
  const ragged = 0.16 * fbm(x * 0.012, z * 0.012, 4, 11);
  return 1 - Math.hypot(dx, dz) + ragged;
}

function brineReach(x, z) {
  const m = headlandMass(x, z);
  let h;
  if (m < 0) h = DEEP + (SHELF - DEEP) * smooth(-0.22, 0, m);
  else {
    const cliff = smooth(0, 0.05, m);
    h = SHELF + (24 - SHELF) * cliff + 46 * smooth(0.05, 0.9, m);
    h += 22 * smooth(0.12, 0.6, m) * (ridged(x * 0.008, z * 0.008, 5, 1) - 0.4);
    h -= 6 * smooth(0.5, 0.9, m) * fbm(x * 0.006, z * 0.006, 3, 4);
  }
  for (const s of STACKS) {
    const dist = Math.hypot(x - s.x, z - s.z);
    if (dist > s.r * 2.4) continue;
    const r = s.r * (0.62 + 0.6 * fbm(x * 0.018 + s.x, z * 0.018 + s.z, 3, 2));
    const k = 1 - dist / r;
    const top = s.h * (0.62 + 0.55 * ridged(x * 0.022 + s.z, z * 0.022 + s.x, 4, 3));
    const sh = k > 0 ? SHELF + (top - SHELF) * smooth(0, 0.3, k) + 6 * ridged(x * 0.06, z * 0.06, 3, 5) * smooth(0.05, 0.4, k) : DEEP + (SHELF - DEEP) * smooth(-0.9, 0, k);
    h = Math.max(h, sh);
  }
  h += 0.8 * fbm(x * 0.05, z * 0.05, 3, 9) * smooth(-30, 2, h);
  return h;
}

let shape = brineReach;

export function setIslandShape(fn, size = 2400, segments = 384) {
  shape = fn ?? brineReach;
  ISLAND_SIZE = size;
  TERRAIN_SEGMENTS = segments;
}

export function islandHeight(x, z) {
  return shape(x, z);
}
