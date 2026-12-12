import { baseShape, ISLES, type Isle } from "./shape";

export type SiteModel = "house" | "lighthouse" | "bar" | "keep" | "fort" | "tavern" | "yard" | "hideout";

export interface Site {
  readonly model: SiteModel;
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly yaw: number;
}

interface Pad {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly fall: number;
  readonly h: number;
}

const HOUSES = 8;
const HOUSE_PAD = 9;
const HOUSE_FALL = 11;
const HOUSE_GAP = 26;
const HOUSE_LOW = 3;
const HOUSE_HIGH = 30;
const FOOTPRINT = 11;
const ROUGH_MAX = 10;
const LIGHTHOUSE_INLAND = 22;
const BAR_INLAND = 12;
const DRY = 1.8;
const TAVERN_OUT = 0.18;
const YARD_OUT = 0.3;
const HIDEOUT_INLAND = 9;
const FORT_PAD = 46;
const FORT_FALL = 36;
const CREST_REACH = 0.45;
const CREST_GRID = 11;
const CREST_RING = 0.7;
const CREST_PROBES = 12;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function along(isle: Isle, a: number, r: number): { x: number; z: number } {
  return { x: isle.x + Math.cos(a) * r, z: isle.z + Math.sin(a) * r };
}

function firstWater(isle: Isle, a: number, from: number, to: number): number {
  for (let r = from; r <= to; r += 2) if (baseShape(along(isle, a, r).x, along(isle, a, r).z) < 0) return r;
  return to;
}

function firstLand(isle: Isle, a: number, from: number, to: number): number {
  for (let r = from; r <= to; r += 2) if (baseShape(along(isle, a, r).x, along(isle, a, r).z) > DRY) return r;
  return to;
}

function roughness(x: number, z: number): { lo: number; hi: number } {
  let lo = Infinity;
  let hi = -Infinity;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const h = baseShape(x + Math.cos(a) * FOOTPRINT, z + Math.sin(a) * FOOTPRINT);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  return { lo, hi };
}

function ringHeights(x: number, z: number, r: number): number[] {
  return Array.from({ length: CREST_PROBES }, (_, k) => {
    const a = (k / CREST_PROBES) * Math.PI * 2;
    return baseShape(x + Math.cos(a) * r, z + Math.sin(a) * r);
  });
}

function crest(isle: Isle, pad: number): { x: number; z: number; h: number } {
  const span = isle.r * CREST_REACH;
  let best = { x: isle.x, z: isle.z, lo: -Infinity, h: 0 };
  for (let i = 0; i < CREST_GRID; i++)
    for (let j = 0; j < CREST_GRID; j++) {
      const x = isle.x - span + (2 * span * i) / (CREST_GRID - 1);
      const z = isle.z - span + (2 * span * j) / (CREST_GRID - 1);
      const ring = ringHeights(x, z, pad * CREST_RING);
      const lo = Math.min(...ring);
      if (lo > best.lo) best = { x, z, lo, h: ring.reduce((a, v) => a + v, 0) / ring.length };
    }
  return best;
}

function angleGap(a: number, b: number): number {
  const d = a - b;
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
}

function houseSpots(isle: Isle): { x: number; z: number; h: number; a: number }[] {
  const found: { x: number; z: number; h: number; a: number; score: number }[] = [];
  for (let k = -14; k <= 14; k++) {
    const a = isle.face + k * 0.11;
    for (let r = isle.r * 0.2; r <= isle.r * 1.15; r += 7) {
      const p = along(isle, a, r);
      const h = baseShape(p.x, p.z);
      if (h < HOUSE_LOW || h > HOUSE_HIGH) continue;
      const { lo, hi } = roughness(p.x, p.z);
      if (lo < DRY || hi - lo > ROUGH_MAX) continue;
      found.push({ ...p, h, a, score: h * 0.5 + angleGap(a, isle.face) * 18 + (hi - lo) * 1.5 });
    }
  }
  found.sort((u, v) => u.score - v.score);
  const picked: { x: number; z: number; h: number; a: number }[] = [];
  for (const f of found) {
    if (picked.length >= HOUSES) break;
    if (picked.every((p) => Math.hypot(p.x - f.x, p.z - f.z) > HOUSE_GAP)) picked.push(f);
  }
  return picked;
}

function plan(): { sites: Site[]; pads: Pad[] } {
  const sites: Site[] = [];
  const pads: Pad[] = [];
  const settle = (model: SiteModel, x: number, z: number, yaw: number, r: number, fall: number, floor: number, level = baseShape(x, z)): void => {
    const h = Math.max(floor, level);
    pads.push({ x, z, r, fall, h });
    sites.push({ model, x, z, y: h, yaw });
  };
  for (const isle of ISLES) {
    if (isle.kind === "port") {
      for (const s of houseSpots(isle)) settle("house", s.x, s.z, -s.a, HOUSE_PAD, HOUSE_FALL, HOUSE_LOW);
      const back = isle.face + Math.PI;
      const tip = along(isle, back, firstWater(isle, back, isle.r * 0.2, isle.r * 1.6) - LIGHTHOUSE_INLAND);
      settle("lighthouse", tip.x, tip.z, 0, 9, 10, 4);
    } else if (isle.kind === "cove") {
      const inner = isle.face + Math.PI;
      const beach = along(isle, inner, firstLand(isle, inner, 0, isle.r * 1.2) + BAR_INLAND);
      settle("bar", beach.x, beach.z, -isle.face, 16, 12, DRY + 0.6);
    } else if (isle.kind === "inn") {
      const at = along(isle, isle.face, isle.r * TAVERN_OUT);
      settle("tavern", at.x, at.z, -isle.face, 17, 14, DRY + 1);
    } else if (isle.kind === "beacon") settle("lighthouse", isle.x, isle.z, -isle.face, 15, 14, 6);
    else if (isle.kind === "yard") {
      const at = along(isle, isle.face, isle.r * YARD_OUT);
      settle("yard", at.x, at.z, -isle.face, 21, 14, DRY + 1);
    } else if (isle.kind === "hideout") {
      const inner = isle.face + Math.PI;
      const beach = along(isle, inner, firstLand(isle, inner, 0, isle.r * 1.2) + HIDEOUT_INLAND);
      settle("hideout", beach.x, beach.z, -isle.face, 12, 10, DRY + 0.6);
    } else if (isle.kind === "fort") {
      const at = crest(isle, FORT_PAD);
      settle("fort", at.x, at.z, -isle.face, FORT_PAD, FORT_FALL, 6, at.h);
    }
    else if (isle.kind === "keep") settle("keep", isle.x, isle.z, 0, 15, 14, 6);
  }
  return { sites, pads };
}

let cached: { sites: Site[]; pads: Pad[] } | null = null;

function layout(): { sites: Site[]; pads: Pad[] } {
  cached ??= plan();
  return cached;
}

export function sites(): readonly Site[] {
  return layout().sites;
}

export function levelled(x: number, z: number, h: number): number {
  let out = h;
  for (const p of layout().pads) {
    const dx = x - p.x;
    const dz = z - p.z;
    const outer = p.r + p.fall;
    const d2 = dx * dx + dz * dz;
    if (d2 >= outer * outer) continue;
    const d = Math.sqrt(d2);
    const t = 1 - smooth(p.r, p.r + p.fall, d);
    out += (p.h - out) * t;
  }
  return out;
}
