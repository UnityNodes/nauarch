import * as THREE from "three";
import { chartShape, ISLES, type Isle } from "./shape";
import { sites } from "./sites";

export const TREE_MODELS = ["island_tree_01", "island_tree_02"] as const;
export type TreeModel = (typeof TREE_MODELS)[number];

export interface Tree {
  readonly model: TreeModel;
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly yaw: number;
  readonly height: number;
}

export const GROVE_LOW = 4;
export const SITE_ROOM = 32;
const GROVE_HIGH = 0.7;
const TREES_PER_RADIUS = 1 / 13;
const FEWEST = 4;
const MOST = 16;
const TRIES = 14;
const REACH = 0.85;
const STEEP = 0.75;
const SLOPE_STEP = 6;
const TREE_SHORT = 11;
const TREE_TALL = 18;
const TREE_ROOM = 14;
const ROOT_SINK = 0.6;
const SKY_FILL = 1.8;

function rng(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    s ^= s >>> 13;
    return (s >>> 0) / 4294967296;
  };
}

function steep(x: number, z: number): boolean {
  const dx = chartShape(x + SLOPE_STEP, z) - chartShape(x - SLOPE_STEP, z);
  const dz = chartShape(x, z + SLOPE_STEP) - chartShape(x, z - SLOPE_STEP);
  return Math.hypot(dx, dz) / (2 * SLOPE_STEP) > STEEP;
}

function roomy(x: number, z: number, near: readonly Tree[]): boolean {
  if (sites().some((s) => Math.hypot(s.x - x, s.z - z) < SITE_ROOM)) return false;
  return near.every((t) => Math.hypot(t.x - x, t.z - z) > TREE_ROOM);
}

function grove(isle: Isle, n: number): Tree[] {
  const rand = rng(n + 1);
  const want = Math.max(FEWEST, Math.min(MOST, Math.round(isle.r * TREES_PER_RADIUS)));
  const out: Tree[] = [];
  for (let i = 0; i < want * TRIES && out.length < want; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * isle.r * REACH;
    const x = isle.x + Math.cos(a) * r;
    const z = isle.z + Math.sin(a) * r;
    const h = chartShape(x, z);
    if (h < GROVE_LOW || h > isle.top * GROVE_HIGH || steep(x, z) || !roomy(x, z, out)) continue;
    out.push({
      model: TREE_MODELS[out.length % TREE_MODELS.length] as TreeModel,
      x,
      z,
      y: h - ROOT_SINK,
      yaw: rand() * Math.PI * 2,
      height: TREE_SHORT + rand() * (TREE_TALL - TREE_SHORT),
    });
  }
  return out;
}

export function groves(): Tree[] {
  return ISLES.flatMap((isle, n) => grove(isle, n));
}

function skyFilled(proto: THREE.Object3D): THREE.Object3D {
  const inner = proto.clone(true);
  inner.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
    const m = o.material.clone();
    m.envMapIntensity = SKY_FILL;
    o.material = m;
  });
  return inner;
}

export function buildGroves(protos: ReadonlyMap<TreeModel, THREE.Object3D>): THREE.Group {
  const g = new THREE.Group();
  const byModel = new Map<TreeModel, Tree[]>();
  for (const t of groves()) byModel.set(t.model, [...(byModel.get(t.model) ?? []), t]);
  for (const [model, trees] of byModel) {
    const raw = protos.get(model);
    if (!raw) continue;
    const proto = skyFilled(raw);
    proto.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(proto);
    const size = box.getSize(new THREE.Vector3());
    const centre = new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    const mats = trees.map((t) => {
      const k = t.height / Math.max(size.y, 1e-3);
      return new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y, t.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.yaw), new THREE.Vector3(k, k, k)).multiply(centre);
    });
    proto.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const inst = new THREE.InstancedMesh(o.geometry, o.material, mats.length);
      mats.forEach((m, i) => inst.setMatrixAt(i, m.clone().multiply(o.matrixWorld)));
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      g.add(inst);
    });
  }
  return g;
}
