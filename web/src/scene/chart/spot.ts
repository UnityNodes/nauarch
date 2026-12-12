import * as THREE from "three";
import type { Placement } from "../ultra/UltraEngine";
import { chartShape, toGround } from "./shape";

export const CHART_POS_KEY = "nauarch.chart.pos.v2";
const BATTLE_SCALE = 25;
const HALF_X = 15;
const HALF_Z = 11;
const STEP = 1;
const CLEAR_DEPTH = -8;
const SEARCH_STEP = 90;
const SEARCH_RINGS = 12;
const SEARCH_BEARINGS = 12;
const AHEAD = 260;

export interface ChartFix {
  readonly x: number;
  readonly y: number;
  readonly h: number;
}

export function readChartFix(): ChartFix | null {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(CHART_POS_KEY) ?? "null") as Partial<ChartFix> | null;
    if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.y)) return null;
    return { x: v.x as number, y: v.y as number, h: Number.isFinite(v.h) ? (v.h as number) : -Math.PI / 2 };
  } catch {
    return null;
  }
}

export function writeChartFix(fix: ChartFix): void {
  try {
    window.sessionStorage.setItem(CHART_POS_KEY, JSON.stringify({ x: Math.round(fix.x), y: Math.round(fix.y), h: Number(fix.h.toFixed(3)) }));
  } catch {
    return;
  }
}

function yawFor(heading: number): number {
  return Math.atan2(-Math.cos(heading), -Math.sin(heading));
}

function clear(origin: THREE.Vector3, yaw: number): boolean {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const p = new THREE.Vector3();
  for (let x = -HALF_X; x <= HALF_X; x += STEP) {
    for (let z = -HALF_Z; z <= HALF_Z; z += STEP) {
      p.set(x, 0, z).applyQuaternion(q).multiplyScalar(BATTLE_SCALE).add(origin);
      if (chartShape(p.x, p.z) > CLEAR_DEPTH) return false;
    }
  }
  return true;
}

export function battleSpot(fix: ChartFix): Placement | null {
  const g = toGround(fix);
  const yaw = yawFor(fix.h);
  const ahead = new THREE.Vector3(g.x + Math.cos(fix.h) * AHEAD, 0, g.z + Math.sin(fix.h) * AHEAD);
  if (clear(ahead, yaw)) return { origin: ahead, scale: BATTLE_SCALE, yaw };
  for (let ring = 1; ring <= SEARCH_RINGS; ring++) {
    for (let b = 0; b < SEARCH_BEARINGS; b++) {
      const a = (b / SEARCH_BEARINGS) * Math.PI * 2;
      const at = ahead.clone().add(new THREE.Vector3(Math.cos(a) * ring * SEARCH_STEP, 0, Math.sin(a) * ring * SEARCH_STEP));
      if (clear(at, yaw)) return { origin: at, scale: BATTLE_SCALE, yaw };
    }
  }
  return null;
}
