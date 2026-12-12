import * as THREE from "three";
import { clone as cloneRigged } from "three/examples/jsm/utils/SkeletonUtils.js";
import { assembleFort, buildShore, decorAround, type ScanModel } from "./scans";
import { chartShape, ISLES, type Isle } from "./shape";
import { buoysOff, fittedAround, spotsFor, type Fitted } from "./landmarks";
import { sites, type Site } from "./sites";

export const HARBOUR_MODELS = ["bar", "house", "keep", "lighthouse", "tavern", "yard", "hideout"] as const;
export type HarbourModel = (typeof HARBOUR_MODELS)[number];

const PIER_DECK = 3.4;
const PIER_SCALE = 1.6;
const PIER_PLANK_Y = 2.65;
const PIER_PITCH = 2.9;
const PIER_BACK = 6;
const PIER_SECTIONS = ["modular_wooden_pier_section_01", "modular_wooden_pier_section_02", "modular_wooden_pier_section_03"] as const;
const PIER_END = "modular_wooden_pier_section_04";
const PIER_PLANKS = "modular_wooden_pier_planks";
const PLANK_STEP = 1.2;
const FORT_SCALE = 1.6;
const DEBRIS = /piece/;
const PORT_PIER = 12;
const COVE_PIER = 7;
const HULL_LENGTH = 17;
const HULL_ALONG = 6;
const HULL_LIFT = 2;
const BARE = /sail|flag/;

interface PierPlace {
  readonly x: number;
  readonly z: number;
  readonly a: number;
  readonly sections: number;
}

function along(isle: Isle, a: number, r: number): { x: number; z: number } {
  return { x: isle.x + Math.cos(a) * r, z: isle.z + Math.sin(a) * r };
}

function edge(isle: Isle, a: number, from: number, to: number, toWater: boolean): number {
  for (let r = from; r <= to; r += 2) {
    const p = along(isle, a, r);
    const h = chartShape(p.x, p.z);
    if (toWater ? h < 0 : h > 0) return r;
  }
  return to;
}

function piers(): PierPlace[] {
  const out: PierPlace[] = [];
  for (const isle of ISLES) {
    if (isle.kind === "port") {
      const p = along(isle, isle.face, edge(isle, isle.face, isle.r * 0.1, isle.r * 1.6, true) - PIER_BACK);
      out.push({ ...p, a: isle.face, sections: PORT_PIER });
    } else if (isle.kind === "cove") {
      const inner = isle.face + Math.PI;
      const p = along(isle, inner, edge(isle, inner, 0, isle.r * 1.2, false) - 2);
      out.push({ ...p, a: isle.face, sections: COVE_PIER });
    }
  }
  return out;
}

function pierRun(kit: THREE.Object3D, at: PierPlace): THREE.Group {
  const run = new THREE.Group();
  const piece = (name: string, along: number, lift: number): void => {
    const src = kit.getObjectByName(name);
    if (!src) return;
    const p = new THREE.Group();
    p.add(src.clone(true));
    p.position.set(-1 * PIER_SCALE, PIER_DECK - (PIER_PLANK_Y - lift) * PIER_SCALE, along * PIER_SCALE);
    p.scale.setScalar(PIER_SCALE);
    run.add(p);
  };
  for (let k = 0; k < at.sections; k++) {
    piece(PIER_SECTIONS[k % PIER_SECTIONS.length] as string, k * PIER_PITCH, 0);
    piece(PIER_PLANKS, k * PIER_PITCH, PIER_PLANK_Y);
    piece(PIER_PLANKS, k * PIER_PITCH + PLANK_STEP, PIER_PLANK_Y);
  }
  piece(PIER_END, at.sections * PIER_PITCH, 0);
  run.position.set(at.x, 0, at.z);
  run.rotation.y = Math.atan2(Math.cos(at.a), Math.sin(at.a));
  return run;
}

function fitted(proto: THREE.Object3D, f: Fitted): THREE.Group {
  const inner = cloneRigged(proto);
  inner.traverse((o) => {
    if (DEBRIS.test(o.name)) o.visible = false;
  });
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  const k = f.height / Math.max(size.y, 1e-3);
  const centre = box.getCenter(new THREE.Vector3());
  const lift = new THREE.Group();
  lift.position.set(-centre.x * k, -box.min.y * k, -centre.z * k);
  lift.scale.setScalar(k);
  lift.add(inner);
  const g = new THREE.Group();
  g.add(lift);
  g.position.set(f.x, f.y, f.z);
  g.rotation.y = f.yaw;
  return g;
}

function hullOnStocks(ship: THREE.Object3D, site: Site): THREE.Group {
  const inner = ship.clone(true);
  inner.traverse((o) => {
    if (BARE.test(o.name)) o.visible = false;
  });
  const hull = inner.getObjectByName("hull") ?? inner;
  const box = new THREE.Box3().setFromObject(hull);
  const size = box.getSize(new THREE.Vector3());
  const k = HULL_LENGTH / Math.max(size.x, 1e-3);
  const centre = box.getCenter(new THREE.Vector3());
  const lift = new THREE.Group();
  lift.position.set(-centre.x * k, -box.min.y * k, -centre.z * k);
  lift.scale.setScalar(k);
  lift.add(inner);
  const g = new THREE.Group();
  g.add(lift);
  g.position.set(site.x + Math.cos(site.yaw) * HULL_ALONG, site.y + HULL_LIFT, site.z - Math.sin(site.yaw) * HULL_ALONG);
  g.rotation.y = site.yaw;
  return g;
}

function landmarkDecor(site: Site, scans: ReadonlyMap<ScanModel, THREE.Object3D>): THREE.Object3D[] {
  const beacon = site.model === "lighthouse" && ISLES.some((i) => i.kind === "beacon" && Math.hypot(i.x - site.x, i.z - site.z) < i.r);
  const all = [...fittedAround(site, spotsFor(site, beacon)), ...(beacon ? buoysOff(site) : [])];
  return all.flatMap((f) => {
    const proto = scans.get(f.model);
    return proto ? [fitted(proto, f)] : [];
  });
}

export function buildHarbour(protos: ReadonlyMap<HarbourModel, THREE.Object3D>, scans: ReadonlyMap<ScanModel, THREE.Object3D>, ship: THREE.Object3D | null = null): THREE.Group {
  const g = new THREE.Group();
  const pierKit = scans.get("modular_wooden_pier");
  const fortKit = scans.get("modular_fort_01");
  if (pierKit) for (const p of piers()) g.add(pierRun(pierKit, p));
  for (const site of sites()) {
    if (site.model === "fort") {
      if (fortKit) {
        const f = assembleFort(fortKit);
        f.position.set(site.x, site.y - 0.3, site.z);
        f.scale.setScalar(FORT_SCALE);
        f.rotation.y = site.yaw;
        g.add(f);
      }
      continue;
    }
    const proto = protos.get(site.model);
    if (!proto) continue;
    const o = proto.clone(true);
    o.position.set(site.x, site.y - 0.2, site.z);
    o.rotation.y = site.yaw;
    g.add(o);
    for (const d of landmarkDecor(site, scans)) g.add(d);
    if (site.model === "yard" && ship) g.add(hullOnStocks(ship, site));
    if (site.model === "bar") {
      for (const d of decorAround(site.x, site.y, site.z, -site.yaw)) {
        const dp = scans.get(d.model);
        if (!dp) continue;
        const c = cloneRigged(dp);
        c.traverse((o) => {
          if (DEBRIS.test(o.name)) o.visible = false;
        });
        c.position.set(d.x, d.y, d.z);
        c.rotation.y = d.yaw;
        c.scale.setScalar(d.scale);
        g.add(c);
      }
    }
  }
  g.add(buildShore(scans));
  return g;
}
