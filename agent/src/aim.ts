import { CELLS, SIZE, type Rng } from "./board.js";

export const UNKNOWN = 0;
export const MISS = 1;
export const HIT = 2;
export const SHIP_SIZES = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
const CHART_CHOICES = 12;

export type Plan = "finish" | "chart" | "hunt";

export interface Aim {
  readonly plan: Plan;
  readonly choices: readonly number[];
}

export function parseMarks(text: string): number[] {
  if (text.length !== CELLS || /[^012]/.test(text)) throw new Error("marks must be 100 digits 0, 1 or 2");
  return Array.from(text, (ch) => Number(ch));
}

function neighbours4(i: number): number[] {
  const out: number[] = [];
  if (i >= SIZE) out.push(i - SIZE);
  if (i % SIZE < SIZE - 1) out.push(i + 1);
  if (i < CELLS - SIZE) out.push(i + SIZE);
  if (i % SIZE > 0) out.push(i - 1);
  return out;
}

export function touches(a: number, b: number): boolean {
  return Math.abs((a % SIZE) - (b % SIZE)) <= 1 && Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) <= 1;
}

export function diagonal(a: number, b: number): boolean {
  return Math.abs((a % SIZE) - (b % SIZE)) === 1 && Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) === 1;
}

function clusters(marks: readonly number[]): number[][] {
  const seen = new Array<boolean>(CELLS).fill(false);
  const out: number[][] = [];
  for (let start = 0; start < CELLS; start++) {
    if (marks[start] !== HIT || seen[start]) continue;
    const stack = [start];
    const ship: number[] = [];
    seen[start] = true;
    while (stack.length) {
      const i = stack.pop() as number;
      ship.push(i);
      for (const n of neighbours4(i))
        if (marks[n] === HIT && !seen[n]) {
          seen[n] = true;
          stack.push(n);
        }
    }
    out.push(ship.sort((a, b) => a - b));
  }
  return out;
}

function closed(marks: readonly number[], x: number, y: number): boolean {
  return x < 0 || y < 0 || x >= SIZE || y >= SIZE || marks[y * SIZE + x] === MISS;
}

function endsClosed(marks: readonly number[], ship: readonly number[]): boolean {
  const xs = ship.map((i) => i % SIZE);
  const ys = ship.map((i) => Math.floor(i / SIZE));
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const horizontal = closed(marks, x0 - 1, y0) && closed(marks, x1 + 1, y0);
  const vertical = closed(marks, x0, y0 - 1) && closed(marks, x0, y1 + 1);
  if (ship.length === 1) return horizontal && vertical;
  return y0 === y1 ? horizontal : vertical;
}

export function sunkShips(marks: readonly number[]): { readonly sunk: number[][]; readonly afloat: number[][] } {
  const remaining = [...SHIP_SIZES];
  const sunk: number[][] = [];
  let afloat = clusters(marks);
  let changed = true;
  while (changed) {
    changed = false;
    const longest = Math.max(0, ...remaining);
    for (const ship of afloat) {
      if (endsClosed(marks, ship) || ship.length >= longest) {
        sunk.push(ship);
        const at = remaining.indexOf(ship.length);
        if (at >= 0) remaining.splice(at, 1);
        afloat = afloat.filter((s) => s !== ship);
        changed = true;
        break;
      }
    }
  }
  return { sunk, afloat };
}

export function lineEnds(ship: readonly number[]): number[] {
  if (ship.length === 1) return neighbours4(ship[0] as number);
  const first = ship[0] as number;
  const last = ship[ship.length - 1] as number;
  const horizontal = Math.floor(first / SIZE) === Math.floor(last / SIZE);
  const out: number[] = [];
  if (horizontal) {
    if (first % SIZE > 0) out.push(first - 1);
    if (last % SIZE < SIZE - 1) out.push(last + 1);
  } else {
    if (first >= SIZE) out.push(first - SIZE);
    if (last < CELLS - SIZE) out.push(last + SIZE);
  }
  return out;
}

export function aim(marks: readonly number[], heat: readonly number[], rng: Rng): Aim {
  const { sunk, afloat } = sunkShips(marks);
  const hits = marks.flatMap((m, i) => (m === HIT ? [i] : []));
  const sunkCells = sunk.flat();
  const open = (c: number): boolean => marks[c] === UNKNOWN && !hits.some((h) => diagonal(h, c)) && !sunkCells.some((s) => touches(s, c));
  const byHeat = (a: number, b: number): number => (heat[b] ?? 0) - (heat[a] ?? 0);
  for (const ship of afloat) {
    const finish = lineEnds(ship).filter(open).sort(byHeat);
    if (finish.length) return { plan: "finish", choices: finish };
  }
  const hot = Array.from({ length: CELLS }, (_, i) => i)
    .filter((c) => (heat[c] ?? 0) > 0 && open(c))
    .sort(byHeat)
    .slice(0, CHART_CHOICES);
  if (hot.length) return { plan: "chart", choices: hot };
  const shuffle = (cells: number[]): number[] => cells.map((c) => ({ c, k: rng() })).sort((a, b) => a.k - b.k).map((x) => x.c);
  const parity = Array.from({ length: CELLS }, (_, i) => i).filter((c) => ((c % SIZE) + Math.floor(c / SIZE)) % 2 === 0 && open(c));
  if (parity.length) return { plan: "hunt", choices: shuffle(parity) };
  const any = Array.from({ length: CELLS }, (_, i) => i).filter(open);
  if (any.length) return { plan: "hunt", choices: shuffle(any) };
  return { plan: "hunt", choices: Array.from({ length: CELLS }, (_, i) => i).filter((c) => marks[c] === UNKNOWN) };
}
