import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface AnswerEntry {
  readonly idx: number;
  readonly cell: number;
  readonly salt: string;
  readonly proof: readonly string[];
  readonly tx: string | null;
}

export interface LineEntry {
  readonly kind: string;
  readonly line: string;
  readonly source: string;
  readonly tx: string | null;
  readonly at: number;
}

export interface AimEntry {
  readonly cell: number;
  readonly plan: string;
  readonly share: number;
  readonly at: number;
}

export interface RevealEntry {
  readonly cells: string;
  readonly salts: readonly string[];
  readonly tx: string | null;
}

export interface Evidence {
  readonly root: string | null;
  readonly answers: readonly AnswerEntry[];
  readonly lines: readonly LineEntry[];
  readonly reveal: RevealEntry | null;
  readonly sunk: readonly (readonly number[])[];
  readonly aims?: readonly AimEntry[];
}

const EMPTY: Evidence = { root: null, answers: [], lines: [], reveal: null, sunk: [], aims: [] };

export class Journal {
  readonly #dir: string;
  readonly #cache = new Map<number, Evidence>();

  constructor(dir: string) {
    this.#dir = dir;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    chmodSync(dir, 0o700);
  }

  #path(id: number): string {
    return join(this.#dir, `evidence-${id}.json`);
  }

  get(id: number): Evidence | null {
    const hit = this.#cache.get(id);
    if (hit) return hit;
    if (!existsSync(this.#path(id))) return null;
    const ev = JSON.parse(readFileSync(this.#path(id), "utf8")) as Evidence;
    this.#cache.set(id, ev);
    return ev;
  }

  #put(id: number, ev: Evidence): void {
    const tmp = `${this.#path(id)}.tmp`;
    writeFileSync(tmp, JSON.stringify(ev), { mode: 0o600 });
    renameSync(tmp, this.#path(id));
    this.#cache.set(id, ev);
  }

  #update(id: number, change: (ev: Evidence) => Evidence): void {
    this.#put(id, change(this.get(id) ?? EMPTY));
  }

  sealed(id: number, root: string): void {
    this.#update(id, (ev) => ({ ...ev, root }));
  }

  answered(id: number, entry: AnswerEntry): void {
    this.#update(id, (ev) => (ev.answers.some((a) => a.idx === entry.idx) ? ev : { ...ev, answers: [...ev.answers, entry] }));
  }

  spoke(id: number, entry: LineEntry): void {
    this.#update(id, (ev) => ({ ...ev, lines: [...ev.lines, entry] }));
  }

  sank(id: number, ship: readonly number[]): void {
    const key = [...ship].sort((a, b) => a - b).join();
    this.#update(id, (ev) => (ev.sunk.some((s) => [...s].sort((a, b) => a - b).join() === key) ? ev : { ...ev, sunk: [...ev.sunk, ship] }));
  }

  aimed(id: number, entry: AimEntry): void {
    this.#update(id, (ev) => ({ ...ev, aims: [...(ev.aims ?? []), entry] }));
  }

  revealed(id: number, entry: RevealEntry): void {
    this.#update(id, (ev) => ({ ...ev, reveal: entry }));
  }
}
