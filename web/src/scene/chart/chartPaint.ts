import { WORLD_H, WORLD_W } from "@/world/world";
import { toGround } from "./shape";

type Rgb = readonly [number, number, number];

const ABYSS: Rgb = [13, 54, 68];
const SHELF: Rgb = [26, 102, 112];
const SHALLOW: Rgb = [58, 146, 142];
const SAND: Rgb = [205, 189, 146];
const GRASS: Rgb = [104, 126, 62];
const SCRUB: Rgb = [126, 124, 80];
const STONE: Rgb = [150, 144, 132];
const FOAM: Rgb = [232, 226, 204];
const DEEP_H = -40;
const SHELF_H = -9;
const BEACH_H = 2.5;
const SCRUB_H = 30;
const STONE_H = 70;
const CONTOUR_H = -9;
const CONTOUR_LIFT = 0.12;
const FOAM_MIX = 0.55;
const RELIEF = 2.4;
const AMBIENT = 0.7;
const DIRECT = 0.5;
const STEEP = 1.8;
const LIGHT = normalize([-1, -1, 1.4]);

function normalize(v: readonly [number, number, number]): readonly [number, number, number] {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.min(1, Math.max(0, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function ramp(h: number, lo: number, hi: number): number {
  return (h - lo) / (hi - lo);
}

function water(h: number): Rgb {
  return h < SHELF_H ? mix(ABYSS, SHELF, ramp(h, DEEP_H, SHELF_H)) : mix(SHELF, SHALLOW, ramp(h, SHELF_H, 0));
}

function land(h: number, slope: number): Rgb {
  if (h < BEACH_H) return SAND;
  const green = h < SCRUB_H ? mix(GRASS, SCRUB, ramp(h, BEACH_H, SCRUB_H)) : mix(SCRUB, STONE, ramp(h, SCRUB_H, STONE_H));
  return mix(green, STONE, ramp(slope, STEEP * 0.6, STEEP * 1.4));
}

export function paintChart(height: (x: number, z: number) => number, w: number, h: number): Uint8ClampedArray<ArrayBuffer> {
  const heights = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const g = toGround({ x: ((i + 0.5) / w) * WORLD_W, y: ((j + 0.5) / h) * WORLD_H });
      heights[j * w + i] = height(g.x, g.z);
    }
  const at = (i: number, j: number): number => heights[Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))] ?? 0;
  const cell = (WORLD_W / w) * 1.5;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const v = at(i, j);
      const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * cell);
      const dz = (at(i, j + 1) - at(i, j - 1)) / (2 * cell);
      let rgb: Rgb;
      if (v <= 0) {
        rgb = water(v);
        const band = (u: number): boolean => u < CONTOUR_H;
        if (band(v) !== band(at(i + 1, j)) || band(v) !== band(at(i, j + 1))) rgb = mix(rgb, FOAM, CONTOUR_LIFT);
      } else {
        const n = normalize([-dx * RELIEF, -dz * RELIEF, 1]);
        const shade = AMBIENT + DIRECT * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
        const base = land(v, Math.hypot(dx, dz));
        rgb = [base[0] * shade, base[1] * shade, base[2] * shade];
        if (at(i - 1, j) <= 0 || at(i + 1, j) <= 0 || at(i, j - 1) <= 0 || at(i, j + 1) <= 0) rgb = mix(rgb, FOAM, FOAM_MIX);
      }
      const k = (j * w + i) * 4;
      out[k] = rgb[0];
      out[k + 1] = rgb[1];
      out[k + 2] = rgb[2];
      out[k + 3] = 255;
    }
  return out;
}
