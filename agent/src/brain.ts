import { diagonal, HIT, lineEnds, MISS, SHIP_SIZES, sunkShips, touches, UNKNOWN } from "./aim.js";
import { CELLS, SIZE, type Rng } from "./board.js";

export type Plan = "finish" | "chart" | "profile" | "density";

export interface CaptainHabits {
  readonly hide: readonly number[];
  readonly boards: number;
}

export interface Intel {
  readonly heat: readonly number[];
  readonly boards: number;
  readonly profile: CaptainHabits | null;
  readonly rank: number;
  readonly tier: number;
}

export interface Shot {
  readonly cell: number;
  readonly plan: Plan;
  readonly share: number;
}

export interface Temper {
  readonly chart: number;
  readonly habit: number;
  readonly keep: number;
}

const TEMPERS: readonly Temper[] = [
  { chart: 0.6, habit: 0, keep: 0.85 },
  { chart: 1, habit: 0.6, keep: 0.9 },
  { chart: 1.4, habit: 1.2, keep: 0.92 },
  { chart: 1.8, habit: 1.8, keep: 0.95 },
  { chart: 2.2, habit: 2.4, keep: 0.97 },
];
const LADDER: readonly Temper[] = [
  { chart: 0, habit: 0, keep: 0.45 },
  { chart: 0.8, habit: 0, keep: 0.8 },
  { chart: 1.4, habit: 1.2, keep: 0.92 },
];
export const TOP_TIER = LADDER.length;
const NAUARCH_FLOOR = 2;
const HIT_PULL = 30;
const PROFILE_SHARE = 0.34;
const CHART_SHARE = 0.25;
const HIDE_FLOOR = 0.05;
const OPENING_AVOID = 0.6;

function remaining(marks: readonly number[]): { sizes: number[]; sunk: number[][]; afloat: number[][] } {
  const { sunk, afloat } = sunkShips(marks);
  const sizes = [...SHIP_SIZES];
  for (const ship of sunk) {
    const at = sizes.indexOf(ship.length);
    if (at >= 0) sizes.splice(at, 1);
  }
  return { sizes, sunk, afloat };
}

function forbidden(marks: readonly number[], sunk: readonly number[][]): boolean[] {
  const hits = marks.flatMap((m, i) => (m === HIT ? [i] : []));
  const sunkCells = sunk.flat();
  return Array.from({ length: CELLS }, (_, c) => hits.some((h) => diagonal(h, c)) || sunkCells.some((s) => s !== c && touches(s, c)));
}

export function density(marks: readonly number[], sizes: readonly number[], sunk: readonly number[][] = []): number[] {
  const out = new Array<number>(CELLS).fill(0);
  const banned = forbidden(marks, sunk);
  const sunkSet = new Set(sunk.flat());
  for (const len of sizes)
    for (let start = 0; start < CELLS; start++)
      for (const horizontal of len === 1 ? [true] : [true, false]) {
        const x = start % SIZE;
        const y = Math.floor(start / SIZE);
        if (horizontal ? x + len > SIZE : y + len > SIZE) continue;
        const body = Array.from({ length: len }, (_, j) => (horizontal ? start + j : start + j * SIZE));
        if (body.some((c) => marks[c] === MISS || sunkSet.has(c) || (marks[c] === UNKNOWN && banned[c]))) continue;
        const covered = body.filter((c) => marks[c] === HIT).length;
        const w = covered > 0 ? HIT_PULL ** covered : 1;
        for (const c of body) if (marks[c] === UNKNOWN) out[c] = (out[c] ?? 0) + w;
      }
  return out;
}

function pick(scored: Array<{ cell: number; score: number }>, keep: number, rng: Rng): number {
  const best = Math.max(...scored.map((s) => s.score));
  const near = scored.filter((s) => s.score >= best * keep);
  return (near[Math.floor(rng() * near.length)] ?? scored[0])?.cell ?? 0;
}

export function temperFor(intel: Intel): Temper {
  const rung = LADDER[intel.tier];
  if (intel.tier < TOP_TIER && rung) return rung;
  return TEMPERS[Math.max(NAUARCH_FLOOR, Math.min(TEMPERS.length - 1, intel.rank))] as Temper;
}

export function hidesWithIntel(tier: number): boolean {
  return tier >= NAUARCH_FLOOR;
}

export function chooseShot(marks: readonly number[], intel: Intel, rng: Rng): Shot {
  const { sizes, sunk, afloat } = remaining(marks);
  const banned = forbidden(marks, sunk);
  const open = (c: number): boolean => marks[c] === UNKNOWN && !banned[c];
  const d = density(marks, sizes, sunk);
  const temper = temperFor(intel);
  for (const ship of afloat) {
    const ends = lineEnds(ship).filter(open);
    if (ends.length) return { cell: pick(ends.map((cell) => ({ cell, score: d[cell] ?? 0 })), 0.999, rng), plan: "finish", share: 0 };
  }
  const cells = Array.from({ length: CELLS }, (_, i) => i).filter(open);
  if (!cells.length) {
    const any = Array.from({ length: CELLS }, (_, i) => i).filter((c) => marks[c] === UNKNOWN);
    return { cell: any[Math.floor(rng() * any.length)] ?? 0, plan: "density", share: 0 };
  }
  const top = Math.max(1, ...cells.map((c) => d[c] ?? 0));
  const chartShare = (c: number): number => (intel.boards > 0 ? (intel.heat[c] ?? 0) / intel.boards : 0);
  const habitShare = (c: number): number => (intel.profile && intel.profile.boards > 0 ? (intel.profile.hide[c] ?? 0) / intel.profile.boards : 0);
  const scored = cells.map((cell) => ({ cell, score: ((d[cell] ?? 0) / top) * (1 + temper.chart * chartShare(cell) + temper.habit * habitShare(cell)) }));
  const cell = pick(scored, temper.keep, rng);
  const habit = habitShare(cell);
  const chart = chartShare(cell);
  if (temper.habit > 0 && habit >= PROFILE_SHARE && temper.habit * habit >= temper.chart * chart) return { cell, plan: "profile", share: Math.round(habit * 100) / 100 };
  if (temper.chart > 0 && chart >= CHART_SHARE) return { cell, plan: "chart", share: Math.round(chart * 100) / 100 };
  return { cell, plan: "density", share: 0 };
}

export function hideWeight(shots: readonly number[], shotBoards: number, opens: readonly number[] | null, openings: number): (cell: number) => number {
  const shotTop = Math.max(1, ...shots);
  return (cell: number): number => {
    const fired = shotBoards > 0 ? (shots[cell] ?? 0) / shotTop : 0;
    const opened = opens && openings > 0 ? Math.min(1, (opens[cell] ?? 0) / openings) : 0;
    return Math.max(HIDE_FLOOR, (1 - fired) ** 2 * (1 - OPENING_AVOID * opened));
  };
}
