import type { PublicMove, ShotView } from "./views";
import { ships } from "./fleet";

const MAX_LINE_CHARS = 240;

export function sanitizeLine(raw: string): string | null {
  const line = Array.from(raw)
    .map((c) => (/\s/u.test(c) ? " " : c))
    .filter((c) => !/\p{Cc}/u.test(c))
    .slice(0, MAX_LINE_CHARS)
    .join("")
    .trim();
  return line ? line : null;
}

export interface SpokenLine {
  readonly text: string;
  readonly kind: string;
  readonly source: string;
  readonly tx: string | null;
  readonly at: number;
}

export function spokenLines(moves: readonly PublicMove[]): SpokenLine[] {
  return moves.flatMap((m): SpokenLine[] => {
    const text = m.line ? sanitizeLine(m.line) : null;
    return text ? [{ text, kind: m.kind, source: m.source, tx: m.tx, at: m.at }] : [];
  });
}

export const CLOSING_KINDS: ReadonlySet<string> = new Set(["won", "lost", "won-other", "lost-other"]);

function sinkingShots(shots: readonly ShotView[], fleet: readonly (readonly number[])[]): number[] {
  const hitAt = new Map(shots.filter((s) => s.result === "Hit").map((s) => [s.index, s.n]));
  return fleet
    .map((ship) => (ship.every((c) => hitAt.has(c)) ? Math.max(...ship.map((c) => hitAt.get(c) as number)) : -1))
    .filter((n) => n >= 0)
    .sort((a, b) => a - b);
}

export function placeLines(
  lines: readonly SpokenLine[],
  history: readonly ShotView[],
  nauarch: string,
  nauarchFleet: readonly (readonly number[])[] | null,
): Map<number, SpokenLine> {
  const ordered = [...history].sort((a, b) => a.n - b.n);
  const his = ordered.filter((s) => s.by === nauarch);
  const mine = ordered.filter((s) => s.by !== nauarch);
  const hitOnCaptain = new Array<number>(100).fill(0);
  for (const s of his) if (s.result === "Hit") hitOnCaptain[s.index] = 1;
  const slots: Record<string, number[]> = {
    challenge: ordered.slice(0, 1).map((s) => s.n),
    sank: sinkingShots(his, ships(hitOnCaptain)),
    "lost-ship": nauarchFleet ? sinkingShots(mine, nauarchFleet) : [],
    won: ordered.slice(-1).map((s) => s.n),
    lost: ordered.slice(-1).map((s) => s.n),
    "won-other": ordered.slice(-1).map((s) => s.n),
    "lost-other": ordered.slice(-1).map((s) => s.n),
  };
  const used = new Map<string, number>();
  const placed = new Map<number, SpokenLine>();
  for (const line of lines) {
    const k = used.get(line.kind) ?? 0;
    used.set(line.kind, k + 1);
    const n = slots[line.kind]?.[k];
    if (n !== undefined && !placed.has(n)) placed.set(n, line);
  }
  return placed;
}
