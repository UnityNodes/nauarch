import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hexToBytes, bytesToHex } from "@noble/hashes/utils.js";
import type { Board } from "./board.js";

export function realmDir(base: string, realm: string): string {
  const slug = realm.replace(/^gno\.land\//, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (!slug) throw new Error("the realm path is empty");
  return join(base, slug);
}

export class BoardStore {
  readonly #dir: string;

  constructor(dir: string) {
    this.#dir = dir;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    chmodSync(dir, 0o700);
  }

  #path(id: number): string {
    return join(this.#dir, `battle-${id}.json`);
  }

  has(id: number): boolean {
    return existsSync(this.#path(id));
  }

  save(id: number, board: Board): void {
    const tmp = `${this.#path(id)}.tmp`;
    writeFileSync(tmp, JSON.stringify({ cells: board.cells, salts: board.salts.map((s) => bytesToHex(s)) }), { mode: 0o600 });
    renameSync(tmp, this.#path(id));
  }

  load(id: number): Board | null {
    if (!this.has(id)) return null;
    const raw = JSON.parse(readFileSync(this.#path(id), "utf8")) as { cells: number[]; salts: string[] };
    return { cells: raw.cells, salts: raw.salts.map((s) => hexToBytes(s)) };
  }
}
