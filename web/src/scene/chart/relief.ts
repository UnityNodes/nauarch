import raw from "./isles.dem.json";

const MARGIN = 1.3;
const ORTHO = 3;
const DIAG = 4;
const BAY_STRIDE = 2;
const BAY_RAYS = 8;
const BAY_ENCLOSED = 6;

export interface Relief {
  readonly name: string;
  readonly size: number;
  readonly elev: Float32Array;
  readonly dist: Float32Array;
  readonly span: number;
  readonly mouth: number;
}

export interface ReliefSample {
  readonly elev: number;
  readonly coast: number;
}

function decode(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function chamfer(land: Uint8Array, n: number, inside: boolean): Float32Array {
  const far = n * DIAG * 2;
  const d = new Float32Array(n * n);
  for (let i = 0; i < d.length; i++) d[i] = (land[i] === 1) === inside ? far : 0;
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= n || y >= n ? (inside ? 0 : far) : (d[y * n + x] ?? far));
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = y * n + x;
      d[k] = Math.min(d[k] ?? far, at(x - 1, y) + ORTHO, at(x, y - 1) + ORTHO, at(x - 1, y - 1) + DIAG, at(x + 1, y - 1) + DIAG);
    }
  for (let y = n - 1; y >= 0; y--)
    for (let x = n - 1; x >= 0; x--) {
      const k = y * n + x;
      d[k] = Math.min(d[k] ?? far, at(x + 1, y) + ORTHO, at(x, y + 1) + ORTHO, at(x + 1, y + 1) + DIAG, at(x - 1, y + 1) + DIAG);
    }
  return d;
}

function build(entry: { readonly name: string; readonly size: number; readonly data: string }): Relief {
  const n = entry.size;
  const q = decode(entry.data);
  const land = q.map((v) => (v > 0 ? 1 : 0));
  const inland = chamfer(land, n, true);
  const offshore = chamfer(land, n, false);
  const reach = n / 2 / MARGIN;
  const elev = new Float32Array(n * n);
  const dist = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const v = q[i] ?? 0;
    elev[i] = v > 0 ? (v - 1) / 254 : 0;
    dist[i] = (v > 0 ? (inland[i] ?? 0) - ORTHO / 2 : -((offshore[i] ?? 0) - ORTHO / 2)) / ORTHO / reach;
  }
  const landCells = land.reduce((a, v) => a + v, 0);
  return { name: entry.name, size: n, elev, dist, span: Math.sqrt(landCells / Math.PI) / reach, mouth: mouthOf(land, n) };
}

export const RELIEFS: readonly Relief[] = (raw as readonly { name: string; size: number; data: string }[]).map(build);

function hitsLand(land: Uint8Array, n: number, x: number, y: number, a: number): boolean {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  for (let t = 1; t < n; t++) {
    const px = Math.round(x + dx * t);
    const py = Math.round(y + dy * t);
    if (px < 0 || py < 0 || px >= n || py >= n) return false;
    if (land[py * n + px] === 1) return true;
  }
  return false;
}

function mouthOf(land: Uint8Array, n: number): number {
  const shore = { x: 0, y: 0, k: 0 };
  const bay = { x: 0, y: 0, k: 0 };
  for (let y = 0; y < n; y += BAY_STRIDE)
    for (let x = 0; x < n; x += BAY_STRIDE) {
      if (land[y * n + x] === 1) {
        shore.x += x;
        shore.y += y;
        shore.k++;
        continue;
      }
      let hits = 0;
      for (let r = 0; r < BAY_RAYS; r++) if (hitsLand(land, n, x, y, (r / BAY_RAYS) * Math.PI * 2)) hits++;
      if (hits < BAY_ENCLOSED) continue;
      bay.x += x;
      bay.y += y;
      bay.k++;
    }
  if (!shore.k || !bay.k) return 0;
  return Math.atan2(bay.y / bay.k - shore.y / shore.k, bay.x / bay.k - shore.x / shore.k);
}

function bilinear(a: Float32Array, n: number, fx: number, fy: number): number {
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const u = fx - i;
  const v = fy - j;
  const p = a[j * n + i] ?? 0;
  const q = a[j * n + i + 1] ?? 0;
  const r = a[(j + 1) * n + i] ?? 0;
  const s = a[(j + 1) * n + i + 1] ?? 0;
  return p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v;
}

export function sampleRelief(relief: Relief, u: number, v: number): ReliefSample {
  const n = relief.size;
  const reach = n / 2 / MARGIN;
  const px = n / 2 + u * reach - 0.5;
  const py = n / 2 + v * reach - 0.5;
  const cx = Math.min(n - 1 - 1e-6, Math.max(0, px));
  const cy = Math.min(n - 1 - 1e-6, Math.max(0, py));
  const outside = Math.hypot(px - cx, py - cy) / reach;
  return { elev: outside > 0 ? 0 : bilinear(relief.elev, n, cx, cy), coast: bilinear(relief.dist, n, cx, cy) - outside };
}
