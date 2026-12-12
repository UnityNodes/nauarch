import { sha256 } from "@noble/hashes/sha2.js";
import { describe, expect, it } from "vitest";
import { answerArgs, decodeBoard, encodeBoard, newBoard, revealArgs, rootHex } from "./board";
import { isLegalFleet, legalFleetText, placeFleet, seededRng, ships } from "./fleet";
import { buildTree, rootFromProof, toHex } from "./merkle";
import { placeLines, sanitizeLine } from "./nauarch";

const LEGAL_A = [0, 1, 2, 3, 20, 21, 22, 26, 27, 28, 40, 41, 44, 45, 48, 49, 60, 62, 64, 66];
const cellsOf = (list: number[]): number[] => Array.from({ length: 100 }, (_, i) => (list.includes(i) ? 1 : 0));
const vectorSalts = Array.from({ length: 100 }, (_, i) => sha256(Uint8Array.of(1, i)));

describe("merkle", () => {
  it("matches the root pinned by the realm and agent tests", () => {
    expect(toHex(buildTree(cellsOf(LEGAL_A), vectorSalts).root)).toBe("8ab7b3f47076706dafea77fdc8f17be3a0d5c88ea848b3c3849b9c1d3ff7df48");
  });

  it("proves every cell back to the root", () => {
    const cells = cellsOf(LEGAL_A);
    const tree = buildTree(cells, vectorSalts);
    for (const i of [0, 37, 99]) {
      expect(toHex(rootFromProof(i, cells[i] as number, vectorSalts[i] as Uint8Array, tree.proof(i)))).toBe(toHex(tree.root));
    }
  });

  it("rejects boards of the wrong size and out of range proofs", () => {
    expect(() => buildTree([1, 0], vectorSalts)).toThrow();
    expect(() => buildTree(cellsOf(LEGAL_A), vectorSalts).proof(100)).toThrow();
  });
});

describe("fleet", () => {
  it("places legal fleets for many seeds", () => {
    for (let seed = 1; seed < 40; seed++) {
      const cells = placeFleet(seededRng(seed));
      expect(isLegalFleet(cells)).toBe(true);
      expect(ships(cells).map((s) => s.length).sort()).toEqual([1, 1, 1, 1, 2, 2, 2, 3, 3, 4]);
    }
  });

  it("rejects touching and bent ships", () => {
    expect(isLegalFleet(cellsOf(LEGAL_A))).toBe(true);
    expect(isLegalFleet(cellsOf([...LEGAL_A.slice(0, 19), 11]))).toBe(false);
    expect(isLegalFleet(cellsOf(LEGAL_A.slice(1)))).toBe(false);
  });
});

describe("board", () => {
  it("builds realm arguments for answer and reveal", () => {
    const board = newBoard(cellsOf(LEGAL_A), vectorSalts);
    expect(rootHex(board)).toBe("8ab7b3f47076706dafea77fdc8f17be3a0d5c88ea848b3c3849b9c1d3ff7df48");
    const a = answerArgs(board, 7, 20);
    expect(a).toMatchObject({ game_id: 7, index: 20, cell: 1, salt: toHex(vectorSalts[20] as Uint8Array) });
    expect(a.proof).toHaveLength(7);
    const r = revealArgs(board, 7);
    expect(r.cells).toHaveLength(100);
    expect(r.salts).toHaveLength(100);
  });

  it("round-trips through storage and refuses tampered data", () => {
    const board = newBoard(placeFleet(seededRng(3)));
    const back = decodeBoard(encodeBoard(board));
    expect(back && rootHex(back)).toBe(rootHex(board));
    expect(decodeBoard("{}")).toBeNull();
    expect(decodeBoard("not json")).toBeNull();
    const bad = JSON.parse(encodeBoard(board)) as { cells: number[] };
    bad.cells[0] = 7;
    expect(decodeBoard(JSON.stringify(bad))).toBeNull();
  });

  it("uses fresh random salts", () => {
    const cells = placeFleet(seededRng(5));
    expect(rootHex(newBoard(cells))).not.toBe(rootHex(newBoard(cells)));
  });
});

describe("nauarch lines", () => {
  it("cleans and caps the line at the realm limit", () => {
    expect(sanitizeLine("  a\nb\u0007c ")).toBe("a bc");
    expect(sanitizeLine("   ")).toBeNull();
    expect([...(sanitizeLine("x".repeat(500)) ?? "")]).toHaveLength(240);
  });

  it("puts each line on the shot it answers", () => {
    const me = "g1me";
    const nau = "g1nau";
    const shot = (n: number, by: string, index: number, result: "Hit" | "Miss") => ({ n, by, index, result, block: n, source: by === nau ? "Model" : "Player" }) as const;
    const history = [shot(0, me, 50, "Hit"), shot(1, me, 51, "Miss"), shot(2, nau, 0, "Hit"), shot(3, nau, 1, "Hit"), shot(4, nau, 9, "Hit"), shot(5, nau, 2, "Miss")];
    const line = (kind: string, text: string) => ({ kind, text, source: "Builtin", tx: null, at: 0 });
    const placed = placeLines([line("challenge", "Hello"), line("sank", "One down"), line("sank", "Two down"), line("lost-ship", "Ouch"), line("won", "Done")], history, nau, [[50]]);
    expect(placed.get(0)?.text).toBe("Hello");
    expect(placed.get(3)?.text).toBe("One down");
    expect(placed.get(4)?.text).toBe("Two down");
    expect(placed.get(5)?.text).toBe("Done");
    expect([...placed.values()].map((l) => l.text)).not.toContain("Ouch");
  });
});

describe("a revealed fleet string", () => {
  it("is legal only when its 100 cells form the fleet", () => {
    const cells = placeFleet(seededRng(3));
    expect(legalFleetText(cells.join(""))).toBe(true);
    expect(legalFleetText("0".repeat(100))).toBe(false);
    expect(legalFleetText(cells.join("").slice(1))).toBe(false);
    expect(legalFleetText(null)).toBe(false);
  });
});
