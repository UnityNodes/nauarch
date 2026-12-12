import { fbm, ridged } from "@/ocean/scene/noise.js";
import { ISLANDS, PLACES, WORLD_H, WORLD_W, type PlaceKind, type Vec } from "@/world/world";
import type { WorldShape } from "../ultra/UltraEngine";
import { RELIEFS, sampleRelief } from "./relief";
import { levelled } from "./sites";

export const CHART_SCALE = 1.5;
const LIFT = 1.3;
const ISLE_REACH = 2.2;
const LANDMARK_REACH = 320;
const LABEL_LIFT = 64;
export const CHART_SIZE = 4800 * CHART_SCALE;
const DEEP = -44;
const SHELF = -9;
const BEACH = 2.6;
const RELIEF_KINDS: ReadonlySet<Kind> = new Set<Kind>(["hill", "stacks", "keep", "beacon", "fort", "port", "cove", "hideout"]);
const MOUTH_KINDS: ReadonlySet<Kind> = new Set<Kind>(["cove", "hideout"]);
const RELIEF_PICK: Partial<Record<Kind, string>> = { keep: "moorea", beacon: "alicudi", fort: "montecristo", port: "salina", cove: "thera", hideout: "molokini" };
const RELIEF_ASPECT = 0.62;
const RELIEF_FIT = 1.1;
const RELIEF_LIFT = 1.6;
const COAST_RISE = 0.05;
const CLIFF_RISE = 0.025;
const GRAIN = 1.6;

export interface Ground {
  readonly x: number;
  readonly z: number;
}

export function toGround(v: Vec): Ground {
  return { x: (v.x - WORLD_W / 2) * CHART_SCALE, z: (v.y - WORLD_H / 2) * CHART_SCALE };
}

export function toChart(x: number, z: number): Vec {
  return { x: x / CHART_SCALE + WORLD_W / 2, y: z / CHART_SCALE + WORLD_H / 2 };
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export type Kind = "hill" | "port" | "cove" | "fort" | "keep" | "stacks" | "inn" | "beacon" | "yard" | "hideout";

export interface Isle {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly top: number;
  readonly kind: Kind;
  readonly face: number;
  readonly relief: number | null;
}

export const PLACE_KIND: Partial<Record<PlaceKind, Kind>> = { port: "port", tavern: "cove", admiralty: "fort", treasury: "keep", gnomes: "inn", beacon: "beacon", shipyard: "yard", smugglers: "hideout" };
const TOPS: Partial<Record<Kind, number>> = { port: 52, fort: 34, keep: 48, cove: 26, stacks: 40, inn: 24, beacon: 42, yard: 15, hideout: 30 };

function nearestPlace(g: Ground): { kind: Kind; face: number } | null {
  let best: { kind: Kind; face: number; d: number } | null = null;
  for (const p of PLACES) {
    const kind = PLACE_KIND[p.kind];
    if (!kind) continue;
    const pg = toGround(p);
    const d = Math.hypot(pg.x - g.x, pg.z - g.z);
    if (d < LANDMARK_REACH * CHART_SCALE && (!best || d < best.d)) best = { kind, face: Math.atan2(pg.z - g.z, pg.x - g.x), d };
  }
  return best;
}

function reliefFor(kind: Kind, n: number): number | null {
  if (!RELIEF_KINDS.has(kind)) return null;
  const named = RELIEFS.findIndex((r) => r.name === RELIEF_PICK[kind]);
  if (named >= 0) return named;
  const reserved = new Set(Object.values(RELIEF_PICK));
  const plain = RELIEFS.flatMap((r, k) => (reserved.has(r.name) ? [] : [k]));
  return plain[n % plain.length] ?? null;
}

export const ISLES: readonly Isle[] = ISLANDS.filter((i) => Number.isFinite(i.radius)).map((i, n) => {
  const g = toGround(i);
  const r = i.radius * CHART_SCALE;
  const place = nearestPlace(g);
  const kind: Kind = place?.kind ?? (n % 4 === 3 ? "stacks" : "hill");
  const relief = reliefFor(kind, n);
  const wanted = LIFT * (TOPS[kind] ?? 18 + i.radius * 0.22 + (n % 3) * 7) * (relief === null ? 1 : RELIEF_LIFT);
  const span = relief === null ? Infinity : r * RELIEF_FIT * (RELIEFS[relief]?.span ?? 1) * RELIEF_ASPECT;
  return { ...g, r, top: Math.min(wanted, span), kind, face: place?.face ?? n * 1.7, relief };
});

export function landmarkOf(v: Vec): { readonly x: number; readonly y: number; readonly z: number } {
  const g = toGround(v);
  let best: Isle | null = null;
  for (const isle of ISLES) {
    const d = Math.hypot(isle.x - g.x, isle.z - g.z);
    if (d < LANDMARK_REACH * CHART_SCALE && (!best || d < Math.hypot(best.x - g.x, best.z - g.z))) best = isle;
  }
  return best ? { x: best.x, y: best.top + LABEL_LIFT, z: best.z } : { x: g.x, y: LABEL_LIFT, z: g.z };
}

const REEF = toGround(PLACES.find((p) => p.kind === "wreck") ?? { x: 0, y: 0 });

function profile(k: number, top: number, x: number, z: number, rough: number): number {
  if (k <= 0) return DEEP + (SHELF - DEEP) * smooth(-0.6, 0, k);
  return SHELF + (BEACH - SHELF) * smooth(0, 0.12, k) + (top - BEACH) * Math.pow(smooth(0.12, 1, k), 1.25) + rough * smooth(0.25, 0.9, k) * (ridged(x * 0.012, z * 0.012, 4, 3) - 0.45);
}

function reliefHeight(x: number, z: number, isle: Isle, index: number): number {
  const relief = RELIEFS[index];
  if (!relief) return DEEP;
  const dx = x - isle.x;
  const dz = z - isle.z;
  const c = Math.cos(isle.face);
  const s = Math.sin(isle.face);
  const scale = isle.r * RELIEF_FIT;
  const along = (dx * c + dz * s) / scale;
  const across = (-dx * s + dz * c) / scale;
  const turn = MOUTH_KINDS.has(isle.kind) ? relief.mouth : 0;
  const flip = MOUTH_KINDS.has(isle.kind) || index % 2 === 0 ? 1 : -1;
  const { elev, coast } = sampleRelief(relief, (along * Math.cos(turn) - across * Math.sin(turn)) * flip, along * Math.sin(turn) + across * Math.cos(turn));
  if (coast <= 0) return DEEP + (SHELF - DEEP) * smooth(-0.6, 0, coast);
  const grain = GRAIN * smooth(0.05, 0.3, coast) * (ridged(x * 0.05, z * 0.05, 3, 21) - 0.45);
  return SHELF + (BEACH - SHELF) * smooth(0, COAST_RISE, coast) + (isle.top - BEACH) * elev * smooth(0, CLIFF_RISE, coast) + grain;
}

function isleHeight(x: number, z: number, isle: Isle): number {
  if (isle.relief !== null) return reliefHeight(x, z, isle, isle.relief);
  const dist = Math.hypot(x - isle.x, z - isle.z);
  const wobble = 0.8 + 0.36 * fbm(x * 0.006 + isle.x, z * 0.006 + isle.z, 3, 2);
  return profile(1 - dist / (isle.r * wobble), isle.top, x, z, isle.kind === "yard" ? 3 : 5);
}

function reef(x: number, z: number): number {
  const rx = x - REEF.x;
  const rz = z - REEF.z;
  const far = 260 * CHART_SCALE;
  if (rx * rx + rz * rz > far * far) return DEEP;
  const d = Math.sqrt(rx * rx + rz * rz) / CHART_SCALE;
  const rocks = ridged(x * 0.03, z * 0.03, 3, 13);
  return -7 + 9 * smooth(0.55, 0.85, rocks) * (1 - smooth(120, 260, d)) - 6 * smooth(140, 260, d);
}

export function baseShape(x: number, z: number): number {
  let h = reef(x, z);
  for (const isle of ISLES) {
    const dx = x - isle.x;
    const dz = z - isle.z;
    const reach = isle.r * ISLE_REACH;
    if (dx * dx + dz * dz > reach * reach) continue;
    h = Math.max(h, isleHeight(x, z, isle));
  }
  const ripple = smooth(-30, 2, h);
  return ripple > 0 ? h + 0.8 * fbm(x * 0.05, z * 0.05, 3, 9) * ripple : h;
}

export function chartShape(x: number, z: number): number {
  return levelled(x, z, baseShape(x, z));
}

export function chartWorld(light: boolean, height: (x: number, z: number) => number = chartShape): WorldShape {
  return { height, size: CHART_SIZE, segments: light ? 768 : 1280, shoreTexels: light ? 1024 : 1536 };
}
