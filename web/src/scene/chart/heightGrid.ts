import { CHART_SIZE, chartShape } from "./shape";

export const GRID_SIZE = CHART_SIZE;
export const GRID_CELLS = 1280;

export interface HeightGrid {
  readonly size: number;
  readonly cells: number;
  readonly data: Float32Array;
}

export function buildGrid(size = GRID_SIZE, cells = GRID_CELLS): HeightGrid {
  const n = cells + 1;
  const data = new Float32Array(n * n);
  const step = size / cells;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = chartShape(-size / 2 + i * step, -size / 2 + j * step);
  return { size, cells, data };
}

const samplers = new WeakMap<HeightGrid, (x: number, z: number) => number>();

export function sampler(grid: HeightGrid): (x: number, z: number) => number {
  const known = samplers.get(grid);
  if (known) return known;
  const made = makeSampler(grid);
  samplers.set(grid, made);
  return made;
}

function makeSampler(grid: HeightGrid): (x: number, z: number) => number {
  const n = grid.cells + 1;
  const step = grid.size / grid.cells;
  const half = grid.size / 2;
  const d = grid.data;
  return (x: number, z: number): number => {
    const fx = Math.min(grid.cells - 1e-6, Math.max(0, (x + half) / step));
    const fz = Math.min(grid.cells - 1e-6, Math.max(0, (z + half) / step));
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const u = fx - i;
    const v = fz - j;
    const a = d[j * n + i] ?? 0;
    const b = d[j * n + i + 1] ?? 0;
    const c = d[(j + 1) * n + i] ?? 0;
    const e = d[(j + 1) * n + i + 1] ?? 0;
    return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v;
  };
}

let pending: Promise<HeightGrid> | null = null;
let ready: HeightGrid | null = null;

export function readyGrid(): HeightGrid | null {
  return ready;
}

export function heightGrid(): Promise<HeightGrid> {
  pending ??= new Promise<HeightGrid>((resolve) => {
    const settle = (g: HeightGrid): void => {
      ready = g;
      resolve(g);
    };
    try {
      const worker = new Worker(new URL("./heightWorker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<HeightGrid>) => {
        worker.terminate();
        settle(e.data);
      };
      worker.onerror = () => {
        worker.terminate();
        settle(buildGrid());
      };
    } catch {
      settle(buildGrid());
    }
  });
  return pending;
}
