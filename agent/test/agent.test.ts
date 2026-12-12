import { strict as assert } from "node:assert";
import { test } from "node:test";
import { aim, HIT, MISS, sunkShips } from "../src/aim.js";
import { cellsText, isLegalFleet, newBoard, placeFleet, proofHex, rootHex, type Board } from "../src/board.js";
import { parseJobs, parseQeval } from "../src/chain.js";

function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 0x1_0000_0000;
  };
}

function vector(): Board {
  const cells = new Array<number>(100).fill(0);
  for (const i of [0, 1, 2, 3, 20, 21, 22, 26, 27, 28, 40, 41, 44, 45, 48, 49, 60, 62, 64, 66]) cells[i] = 1;
  const salts = Array.from({ length: 100 }, (_, i) => {
    const h = new Uint8Array(32);
    return h.map((_, j) => (j === 0 ? 1 : j === 1 ? i : 0));
  });
  return { cells, salts };
}

test("random fleets are always legal", () => {
  const rng = seeded(7);
  for (let i = 0; i < 200; i++) assert.ok(isLegalFleet(placeFleet(rng)));
});

test("board root matches the cross-language vector the realm checks", async () => {
  const { sha256 } = await import("@noble/hashes/sha2.js");
  const b = vector();
  const salts = Array.from({ length: 100 }, (_, i) => sha256(Uint8Array.of(1, i)));
  assert.equal(rootHex({ cells: b.cells, salts }), "8ab7b3f47076706dafea77fdc8f17be3a0d5c88ea848b3c3849b9c1d3ff7df48");
});

test("a proof is seven hashes", () => {
  const board = newBoard(seeded(3));
  assert.equal(proofHex(board, 42).length, 7 * 64);
  assert.equal(cellsText(board).length, 100);
  assert.throws(() => proofHex(board, 100));
});

test("the Nauarch finishes a wounded ship along its line", () => {
  const marks = new Array<number>(100).fill(0);
  marks[44] = HIT;
  marks[45] = HIT;
  const plan = aim(marks, new Array(100).fill(0), seeded(1));
  assert.equal(plan.plan, "finish");
  assert.deepEqual([...plan.choices].sort((a, b) => a - b), [43, 46]);
});

test("water around a sunk ship and diagonals of hits are never fired at", () => {
  const marks = new Array<number>(100).fill(0);
  marks[0] = HIT;
  marks[1] = MISS;
  marks[10] = MISS;
  const { sunk } = sunkShips(marks);
  assert.equal(sunk.length, 1);
  const plan = aim(marks, new Array(100).fill(0), seeded(2));
  assert.equal(plan.plan, "hunt");
  assert.ok(!plan.choices.includes(11));
});

test("with no wounded ship he hunts the hottest water on the Admiralty map", () => {
  const heat = new Array<number>(100).fill(0);
  heat[77] = 9;
  heat[12] = 4;
  const plan = aim(new Array(100).fill(0), heat, seeded(4));
  assert.equal(plan.plan, "chart");
  assert.deepEqual(plan.choices.slice(0, 2), [77, 12]);
});

test("a four-cell hit cluster counts as sunk even with open ends", () => {
  const marks = new Array<number>(100).fill(0);
  for (const c of [52, 53, 54, 55]) marks[c] = HIT;
  assert.equal(sunkShips(marks).sunk.length, 1);
});

test("qeval output and the job feed parse", () => {
  assert.equal(parseQeval('("12 1 0 -1 900 -1;13 0 0 -1 0 -1" string)'), "12 1 0 -1 900 -1;13 0 0 -1 0 -1");
  assert.equal(parseQeval("(7 int)"), "7");
  const jobs = parseJobs("12 1 0 -1 900 -1 0 0 0;13 2 1 -1 950 1 1 0 0");
  assert.equal(jobs.length, 2);
  assert.deepEqual(jobs[1], { id: 13, status: 2, shooter: 1, pending: -1, deadline: 950, winner: 1, reason: 1, scored: false, revealed: false });
  assert.deepEqual(parseJobs(""), []);
  assert.throws(() => parseJobs("1 2 3"));
});

test("each realm keeps its boards and evidence in its own folder", async () => {
  const { realmDir } = await import("../src/store.js");
  const v2 = realmDir("/data", "gno.land/r/g1abc/nauarch/v2");
  const v3 = realmDir("/data", "gno.land/r/g1abc/nauarch/v3");
  assert.notEqual(v2, v3);
  assert.equal(v3, "/data/r_g1abc_nauarch_v3");
  assert.throws(() => realmDir("/data", ""));
});
