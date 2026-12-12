import type { Vec } from "@/world/world";
import { CHART_SCALE, chartShape, toGround } from "./shape";

export const SHOAL = -1;
const HULL_GAP = 0.6;
const WATER_MARGIN = 2;
const SEARCH_STEP = 10;
const SEARCH_RINGS = 60;
const SEARCH_BEARINGS = 16;

export interface Hull extends Vec {
  readonly len: number;
}

export function keelDepth(at: Vec, heading: number, length: number): number {
  const reach = length / 2 / CHART_SCALE;
  return Math.max(
    ...[reach, 0].map((d) => {
      const g = toGround({ x: at.x + Math.cos(heading) * d, y: at.y + Math.sin(heading) * d });
      return chartShape(g.x, g.z);
    }),
  );
}

export function aground(from: Vec, to: Vec, heading: number, length: number, was = heading): boolean {
  const now = keelDepth(from, was, length);
  const next = keelDepth(to, heading, length);
  return next > SHOAL && next > now;
}

export function freeWater(at: Vec, heading: number, length: number): Vec {
  const afloat = (p: Vec): boolean => keelDepth(p, heading, length) <= SHOAL - WATER_MARGIN;
  if (afloat(at)) return at;
  for (let ring = 1; ring <= SEARCH_RINGS; ring++) {
    for (let b = 0; b < SEARCH_BEARINGS; b++) {
      const a = (b / SEARCH_BEARINGS) * Math.PI * 2;
      const p = { x: at.x + Math.cos(a) * ring * SEARCH_STEP, y: at.y + Math.sin(a) * ring * SEARCH_STEP };
      if (afloat(p)) return p;
    }
  }
  return at;
}

export function rams(from: Vec, to: Vec, length: number, others: readonly Hull[]): boolean {
  return others.some((o) => {
    const clear = ((length + o.len) / 2 / CHART_SCALE) * (1 + HULL_GAP);
    const next = Math.hypot(to.x - o.x, to.y - o.y);
    return next < clear && next < Math.hypot(from.x - o.x, from.y - o.y);
  });
}


export function holdCourse(from: Vec, target: Vec, length: number, others: readonly Hull[]): boolean {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return false;
  const reach = Math.min(dist, length / 2 / CHART_SCALE);
  const heading = Math.atan2(dy, dx);
  const step = { x: from.x + (dx / dist) * reach, y: from.y + (dy / dist) * reach };
  return !aground(from, step, heading, length) && !rams(from, step, length, others);
}
