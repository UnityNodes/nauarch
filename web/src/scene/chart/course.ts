import { WORLD_H, WORLD_W, type Helm, type Vec } from "@/world/world";
import { SHOAL } from "./collide";
import { chartShape, toGround } from "./shape";

const CELL = 20;
const CLEAR = 18;
const CLEAR_BEARINGS = 8;
const PASS = CELL * 1.5;
const COLS = Math.ceil(WORLD_W / CELL);
const ROWS = Math.ceil(WORLD_H / CELL);
const STEPS: readonly (readonly [number, number, number])[] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

let grid: Uint8Array | null = null;

function depthAt(p: Vec): number {
  const g = toGround(p);
  return chartShape(g.x, g.z);
}

function openAt(p: Vec): boolean {
  if (depthAt(p) > SHOAL) return false;
  for (let b = 0; b < CLEAR_BEARINGS; b++) {
    const a = (b / CLEAR_BEARINGS) * Math.PI * 2;
    if (depthAt({ x: p.x + Math.cos(a) * CLEAR, y: p.y + Math.sin(a) * CLEAR }) > SHOAL) return false;
  }
  return true;
}

function centre(i: number): Vec {
  return { x: ((i % COLS) + 0.5) * CELL, y: (Math.floor(i / COLS) + 0.5) * CELL };
}

function cellOf(p: Vec): number {
  const c = Math.min(COLS - 1, Math.max(0, Math.floor(p.x / CELL)));
  const r = Math.min(ROWS - 1, Math.max(0, Math.floor(p.y / CELL)));
  return r * COLS + c;
}

export function waterGrid(): Uint8Array {
  if (grid) return grid;
  const g = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < g.length; i++) g[i] = openAt(centre(i)) ? 1 : 0;
  grid = g;
  return g;
}

function nearestOpen(g: Uint8Array, from: number): number | null {
  if (g[from]) return from;
  const seen = new Uint8Array(g.length);
  const queue = [from];
  seen[from] = 1;
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q] as number;
    const c = i % COLS;
    const r = Math.floor(i / COLS);
    for (const [dc, dr] of STEPS) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const n = nr * COLS + nc;
      if (seen[n]) continue;
      if (g[n]) return n;
      seen[n] = 1;
      queue.push(n);
    }
  }
  return null;
}

function search(g: Uint8Array, start: number, goal: number): number[] | null {
  const cost = new Float64Array(g.length).fill(Infinity);
  const came = new Int32Array(g.length).fill(-1);
  const done = new Uint8Array(g.length);
  const gc = goal % COLS;
  const gr = Math.floor(goal / COLS);
  const guess = (i: number): number => Math.hypot((i % COLS) - gc, Math.floor(i / COLS) - gr);
  const open: { i: number; f: number }[] = [{ i: start, f: guess(start) }];
  cost[start] = 0;
  while (open.length > 0) {
    let best = 0;
    for (let k = 1; k < open.length; k++) if ((open[k] as { f: number }).f < (open[best] as { f: number }).f) best = k;
    const { i } = open[best] as { i: number };
    open[best] = open[open.length - 1] as { i: number; f: number };
    open.pop();
    if (done[i]) continue;
    done[i] = 1;
    if (i === goal) {
      const path = [i];
      while (came[path[0] as number] !== -1) path.unshift(came[path[0] as number] as number);
      return path;
    }
    const c = i % COLS;
    const r = Math.floor(i / COLS);
    for (const [dc, dr, w] of STEPS) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const n = nr * COLS + nc;
      if (!g[n] || done[n]) continue;
      if (dc !== 0 && dr !== 0 && (!g[r * COLS + nc] || !g[nr * COLS + c])) continue;
      const next = (cost[i] as number) + w;
      if (next >= (cost[n] as number)) continue;
      cost[n] = next;
      came[n] = i;
      open.push({ i: n, f: next + guess(n) });
    }
  }
  return null;
}

function clearLine(g: Uint8Array, a: Vec, b: Vec): boolean {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.ceil(d / (CELL / 3)));
  for (let s = 0; s <= n; s++) {
    const t = s / n;
    if (!g[cellOf({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })]) return false;
  }
  return true;
}

function pull(g: Uint8Array, points: readonly Vec[]): Vec[] {
  const out: Vec[] = [];
  let i = 0;
  while (i < points.length - 1) {
    let j = points.length - 1;
    while (j > i + 1 && !clearLine(g, points[i] as Vec, points[j] as Vec)) j--;
    out.push(points[j] as Vec);
    i = j;
  }
  return out;
}

export function plotCourse(from: Vec, to: Vec): Vec[] {
  const g = waterGrid();
  const start = nearestOpen(g, cellOf(from));
  const goalCell = cellOf(to);
  const goal = nearestOpen(g, goalCell);
  if (start === null || goal === null) return [];
  const end = goal === goalCell ? to : centre(goal);
  if (g[cellOf(from)] && clearLine(g, from, end)) return [end];
  const cells = search(g, start, goal);
  if (!cells) return [];
  const points = [from, ...cells.slice(1, -1).map(centre), end];
  return pull(g, points);
}

export interface Course {
  readonly helm: Helm;
  readonly legs: readonly Vec[];
}

export function nextLeg(c: Course): Course {
  const [next, ...rest] = c.legs;
  if (!next) return c;
  const t = c.helm.target;
  const reached = !t || Math.hypot(t.x - c.helm.pos.x, t.y - c.helm.pos.y) < PASS;
  if (!reached) return c;
  return { helm: { ...c.helm, target: next }, legs: rest };
}

export function startCourse(helm: Helm, to: Vec): Course {
  const [first, ...rest] = plotCourse(helm.pos, to);
  return { helm: { ...helm, target: first ?? null }, legs: rest };
}

const ISLE_PICK = 360;

export function harbourFor(to: Vec, places: readonly Vec[]): Vec {
  if (depthAt(to) <= SHOAL) return to;
  let best: Vec | null = null;
  let bestD = ISLE_PICK;
  for (const p of places) {
    const d = Math.hypot(p.x - to.x, p.y - to.y);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best ?? to;
}
