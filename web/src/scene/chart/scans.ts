import * as THREE from "three";
import { chartShape, ISLES, type Isle } from "./shape";

export const SCAN_MODELS = ["coast_rocks_01", "coast_rocks_02", "modular_fort_01", "modular_wooden_pier", "cannon_01", "wooden_barrels_01", "wooden_lantern_01", "treasure_chest", "wooden_crate_01", "garden_gnome", "wooden_picnic_table", "wine_barrel_01", "standing_chalkboard_01", "lifebuoy", "ocean_buoy"] as const;
export type ScanModel = (typeof SCAN_MODELS)[number];

const SHORE_SAMPLES = 72;
const SLAB_EVERY = 2;
const ROCK_SPACING = 50;

interface Edge {
  readonly x: number;
  readonly z: number;
  readonly normal: number;
}

function coast(isle: Isle): Edge[] {
  const out: Edge[] = [];
  for (let i = 0; i < SHORE_SAMPLES; i++) {
    const a = (i / SHORE_SAMPLES) * Math.PI * 2;
    let r = isle.r * 2.2;
    while (r > 4 && chartShape(isle.x + Math.cos(a) * r, isle.z + Math.sin(a) * r) < 0) r -= 3;
    if (r <= 4) continue;
    const x = isle.x + Math.cos(a) * r;
    const z = isle.z + Math.sin(a) * r;
    out.push({ x, z, normal: a });
  }
  return out;
}

interface Instance {
  readonly model: ScanModel;
  readonly matrix: THREE.Matrix4;
}

function place(model: ScanModel, x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz: number): Instance {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(sx, sy, sz));
  return { model, matrix: m };
}

export function shoreInstances(): Instance[] {
  const out: Instance[] = [];
  let n = 0;
  for (const isle of ISLES) {
    const edges = coast(isle);
    const step = Math.max(1, Math.round((edges.length * ROCK_SPACING) / (Math.PI * 2 * isle.r)));
    for (let i = 0; i < edges.length; i += step) {
      const e = edges[i] as Edge;
      n++;
      if (n % SLAB_EVERY !== 0) continue;
      const yaw = -e.normal + Math.PI / 2;
      out.push(place(n % 4 ? "coast_rocks_02" : "coast_rocks_01", e.x, -1.4, e.z, yaw + (n % 5) * 0.4, 0.45 + (n % 3) * 0.1, 0.8, 0.45));
    }
  }
  return out;
}

export function buildShore(protos: ReadonlyMap<ScanModel, THREE.Object3D>): THREE.Group {
  const g = new THREE.Group();
  const byModel = new Map<ScanModel, THREE.Matrix4[]>();
  for (const i of shoreInstances()) byModel.set(i.model, [...(byModel.get(i.model) ?? []), i.matrix]);
  for (const [model, mats] of byModel) {
    const proto = protos.get(model);
    if (!proto) continue;
    proto.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(proto);
    const centre = new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -box.max.z);
    proto.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const inst = new THREE.InstancedMesh(o.geometry, o.material, mats.length);
      mats.forEach((m, k) => inst.setMatrixAt(k, m.clone().multiply(centre).multiply(o.matrixWorld)));
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.castShadow = false;
      inst.receiveShadow = true;
      g.add(inst);
    });
  }
  return g;
}

const FORT_SIDE = 29.2;
const WALL_RUN = 14.6;
const THICK = 4.2;
const THIN = 2.5;
const GATE_RUN = 7.4;
const KIT = "modular_fort_01_";

export function assembleFort(kit: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const half = FORT_SIDE / 2;
  const put = (name: string, x: number, z: number, yaw: number): void => {
    const src = kit.getObjectByName(KIT + name);
    if (!src) return;
    const p = new THREE.Group();
    p.add(src.clone(true));
    p.position.set(x, 0, z);
    p.rotation.set(0, yaw, 0);
    g.add(p);
  };
  const across = Math.PI / 2;
  for (const k of [0, 1]) {
    const wall = k ? "wall_thick_straight_02" : "wall_thick_straight_01";
    put(wall, -half - THICK / 2, -half + k * WALL_RUN, 0);
    put(wall, half - THICK / 2, -half + k * WALL_RUN, 0);
    put(wall, -half + k * WALL_RUN, -half + THICK / 2, across);
  }
  put("wall_thick_straight_01", -half, half + THICK / 2, across);
  put("wall_thin_gate_01", 0, half + THIN / 2, across);
  put("wall_thin_straight_04", GATE_RUN, half + THIN / 2, across);
  for (const [x, z] of [[-half, -half], [half, -half], [-half, half], [half, half]] as const) put("tower_round", x, z, 0);
  return g;
}

export interface DecorPlace {
  readonly model: ScanModel;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
}

export function decorAround(x: number, y: number, z: number, face: number): DecorPlace[] {
  const at = (dx: number, dz: number): { x: number; z: number } => ({
    x: x + Math.cos(face) * dx - Math.sin(face) * dz,
    z: z + Math.sin(face) * dx + Math.cos(face) * dz,
  });
  const out: DecorPlace[] = [];
  const spots: [ScanModel, number, number, number][] = [
    ["wooden_barrels_01", 9, -9, 1.6],
    ["wooden_barrels_01", -6, 8, 1.6],
    ["cannon_01", 15, 5, 2.2],
    ["cannon_01", 15, -4, 2.2],
    ["treasure_chest", 12, 0, 2.4],
    ["wooden_crate_01", 10, 7, 3],
    ["wooden_crate_01", 11, 8.2, 2.6],
  ];
  for (const [model, dx, dz, scale] of spots) {
    const p = at(dx, dz);
    out.push({ model, x: p.x, y: Math.max(y, chartShape(p.x, p.z)), z: p.z, yaw: -face + dx * 0.3, scale });
  }
  return out;
}
