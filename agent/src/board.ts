import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";

export const SIZE = 10;
export const CELLS = SIZE * SIZE;
export const FLEET_CELLS = 20;
const DEPTH = 7;
const LEAVES = 1 << DEPTH;
const FLEET: ReadonlyArray<readonly [length: number, count: number]> = [
  [4, 1],
  [3, 2],
  [2, 3],
  [1, 4],
];
const PLACEMENT_ATTEMPTS = 200;

export type Rng = () => number;

export interface Board {
  readonly cells: readonly number[];
  readonly salts: readonly Uint8Array[];
}

function hash(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const buf = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    buf.set(p, at);
    at += p.length;
  }
  return sha256(buf);
}

function levels(board: Board): Uint8Array[][] {
  let level = Array.from({ length: LEAVES }, (_, i) => (i < CELLS ? hash(Uint8Array.of(i, board.cells[i] as number), board.salts[i] as Uint8Array) : new Uint8Array(32)));
  const out = [level];
  while (level.length > 1) {
    const next: Uint8Array[] = [];
    for (let i = 0; i < level.length; i += 2) next.push(hash(level[i] as Uint8Array, level[i + 1] as Uint8Array));
    level = next;
    out.push(level);
  }
  return out;
}

export function rootHex(board: Board): string {
  const all = levels(board);
  return bytesToHex((all[all.length - 1] as Uint8Array[])[0] as Uint8Array);
}

export function proofHex(board: Board, index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= CELLS) throw new Error(`cell ${index} is off the board`);
  let pos = index;
  return levels(board)
    .slice(0, DEPTH)
    .map((lv) => {
      const sibling = lv[pos ^ 1] as Uint8Array;
      pos >>= 1;
      return bytesToHex(sibling);
    })
    .join("");
}

export function saltHex(board: Board, index: number): string {
  return bytesToHex(board.salts[index] as Uint8Array);
}

export function cellsText(board: Board): string {
  return board.cells.join("");
}

export function saltsHex(board: Board): string {
  return board.salts.map((s) => bytesToHex(s)).join("");
}

export function neighbours8(i: number): number[] {
  const x = i % SIZE;
  const y = Math.floor(i / SIZE);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE) out.push(ny * SIZE + nx);
    }
  return out;
}

export function isLegalFleet(cells: readonly number[]): boolean {
  if (cells.length !== CELLS || cells.some((c) => c !== 0 && c !== 1)) return false;
  if (cells.filter((c) => c === 1).length !== FLEET_CELLS) return false;
  const seen = new Array<boolean>(CELLS).fill(false);
  const counts = new Map<number, number>();
  for (let start = 0; start < CELLS; start++) {
    if (cells[start] !== 1 || seen[start]) continue;
    const stack = [start];
    const ship: number[] = [];
    seen[start] = true;
    while (stack.length) {
      const i = stack.pop() as number;
      ship.push(i);
      for (const n of neighbours8(i))
        if (cells[n] === 1 && !seen[n]) {
          seen[n] = true;
          stack.push(n);
        }
    }
    const xs = ship.map((i) => i % SIZE);
    const ys = ship.map((i) => Math.floor(i / SIZE));
    const row = ys.every((y) => y === ys[0]);
    const col = xs.every((x) => x === xs[0]);
    const span = row ? Math.max(...xs) - Math.min(...xs) + 1 : col ? Math.max(...ys) - Math.min(...ys) + 1 : -1;
    if (span !== ship.length || span > 4) return false;
    counts.set(span, (counts.get(span) ?? 0) + 1);
  }
  return FLEET.every(([len, n]) => counts.get(len) === n);
}

export function placeFleet(rng: Rng, weight: (cell: number) => number = () => 1): number[] {
  for (let attempt = 0; attempt < PLACEMENT_ATTEMPTS; attempt++) {
    const cells = new Array<number>(CELLS).fill(0);
    const blocked = new Array<boolean>(CELLS).fill(false);
    let ok = true;
    for (const [len, count] of FLEET) {
      for (let k = 0; k < count && ok; k++) {
        const options: Array<{ cells: number[]; w: number }> = [];
        for (let start = 0; start < CELLS; start++)
          for (const horizontal of [true, false]) {
            const x = start % SIZE;
            const y = Math.floor(start / SIZE);
            if (horizontal ? x + len > SIZE : y + len > SIZE) continue;
            const body = Array.from({ length: len }, (_, j) => (horizontal ? start + j : start + j * SIZE));
            if (body.some((c) => blocked[c])) continue;
            options.push({ cells: body, w: body.reduce((s, c) => s + Math.max(weight(c), 0.0001), 0) });
          }
        if (!options.length) {
          ok = false;
          break;
        }
        const total = options.reduce((s, o) => s + o.w, 0);
        let pick = rng() * total;
        const chosen = options.find((o) => (pick -= o.w) <= 0) ?? (options[options.length - 1] as { cells: number[] });
        for (const c of chosen.cells) {
          cells[c] = 1;
          blocked[c] = true;
          for (const n of neighbours8(c)) blocked[n] = true;
        }
      }
      if (!ok) break;
    }
    if (ok && isLegalFleet(cells)) return cells;
  }
  throw new Error("could not place a fleet");
}

export function cryptoRng(): Rng {
  return () => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return (buf[0] as number) / 0x1_0000_0000;
  };
}

export function newBoard(rng: Rng, weight?: (cell: number) => number): Board {
  const cells = placeFleet(rng, weight);
  const salts = Array.from({ length: CELLS }, () => crypto.getRandomValues(new Uint8Array(32)));
  return { cells, salts };
}

export function cellName(cell: number): string {
  return "ABCDEFGHIJ"[cell % SIZE] + String(Math.floor(cell / SIZE) + 1);
}

export function fleetShips(cells: readonly number[]): number[][] {
  const seen = new Array<boolean>(CELLS).fill(false);
  const out: number[][] = [];
  for (let start = 0; start < CELLS; start++) {
    if (cells[start] !== 1 || seen[start]) continue;
    const stack = [start];
    const ship: number[] = [];
    seen[start] = true;
    while (stack.length) {
      const i = stack.pop() as number;
      ship.push(i);
      for (const n of neighbours8(i))
        if (cells[n] === 1 && !seen[n]) {
          seen[n] = true;
          stack.push(n);
        }
    }
    out.push(ship);
  }
  return out;
}

export function verifyAnswer(root: string, index: number, cell: number, salt: string, proof: readonly string[]): boolean {
  if (!Number.isInteger(index) || index < 0 || index >= CELLS || (cell !== 0 && cell !== 1) || proof.length !== DEPTH) return false;
  if (!/^[0-9a-f]{64}$/.test(salt) || !proof.every((p) => /^[0-9a-f]{64}$/.test(p))) return false;
  let node = hash(Uint8Array.of(index, cell), hexToBytes(salt));
  let pos = index;
  for (const sibling of proof) {
    const s = hexToBytes(sibling);
    node = pos % 2 === 0 ? hash(node, s) : hash(s, node);
    pos = Math.floor(pos / 2);
  }
  return bytesToHex(node) === root.replace(/^0x/, "").toLowerCase();
}
