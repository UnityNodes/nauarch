import { describe, expect, it } from "vitest";
import { answerArgs, newBoard, revealArgs } from "@/lib/board";
import type { GameView, ShotView } from "@/lib/views";
import type { NauarchEvidence } from "@/lib/proofs";
import { placeFleet, seededRng } from "@/lib/fleet";
import { toHex } from "@/lib/merkle";
import { buildReport } from "./verify";

const ME = "g10xcqpzrky6eff2g52qdye53xkk9jxkvrjuxlp8";
const NAU = "g1a0qwuze2h85zw7nqpsj3ga0z9geyrgwpyrm3m2";

describe("verify report", () => {
  const his = newBoard(placeFleet(seededRng(11)));
  const ship = his.cells.indexOf(1);
  const water = his.cells.indexOf(0);
  const answer = (i: number) => {
    const a = answerArgs(his, 1, i);
    return { idx: a.index, cell: a.cell, salt: a.salt, proof: a.proof, tx: `tx${i}` };
  };
  const game = { id: 1, a: ME, b: NAU, root_b: toHex(his.tree.root), revealed_b: true } as GameView;
  const history: ShotView[] = [
    { n: 0, by: ME, index: ship, result: "Hit", block: 1, source: "Player" },
    { n: 1, by: NAU, index: 5, result: "Miss", block: 2, source: "Model" },
    { n: 2, by: ME, index: water, result: "Miss", block: 3, source: "Player" },
  ];
  const ev = (over: Partial<NauarchEvidence> = {}): NauarchEvidence => ({
    root: game.root_b, answers: [answer(ship), answer(water)], reveal: null, sunk: [], aims: [],
    moves: [{ kind: "challenge", source: "Builtin", line: " Aye.\n", tx: "ai", at: 1 }, { kind: "sank", source: "Builtin", line: "   ", tx: "ai2", at: 2 }, { kind: "won", source: "Builtin", line: "Later.", tx: null, at: 3 }],
    ...over,
  });

  it("checks every Nauarch answer against his committed root and lists his lines with their transactions", () => {
    const r = buildReport(game, history, ev());
    expect(r.shots.map((s) => s.proof)).toEqual(["ok", "chain", "ok"]);
    expect(r.proofsOk).toBe(2);
    expect(r.moves).toEqual([
      { kind: "challenge", source: "Builtin", line: "Aye.", tx: "ai" },
      { kind: "won", source: "Builtin", line: "Later.", tx: null },
    ]);
    expect(r.spokenOnChain).toBe(1);
    expect(r.revealCheck).toBeNull();
  });

  it("flags a lying answer and a reveal that does not match", () => {
    const lie = { ...answer(ship), cell: 0 };
    const other = revealArgs(newBoard(placeFleet(seededRng(12))), 1);
    const r = buildReport(game, history, ev({ answers: [lie], reveal: { cells: other.cells, salts: other.salts, tx: "rv" } }));
    expect(r.shots[0]?.proof).toBe("bad");
    expect(r.revealCheck).toBe("bad");
  });

  it("ignores a server root and checks against the realm root", () => {
    const r = buildReport({ ...game, root_b: "00".repeat(32) }, history, ev({ root: game.root_b }));
    expect(r.shots[0]?.proof).toBe("bad");
    expect(buildReport(game, history, null).shots[0]?.proof).toBe("chain");
  });

  it("accepts the real reveal", () => {
    const rv = revealArgs(his, 1);
    const r = buildReport(game, history, ev({ reveal: { cells: rv.cells, salts: rv.salts, tx: "rv" } }));
    expect(r.revealCheck).toBe("ok");
    expect(r.nauarchFleet?.length).toBe(10);
  });

  it("falls back to the fleet the realm stored when the harbour has no reveal", () => {
    const rv = revealArgs(his, 1);
    const r = buildReport({ ...game, fleet_b: rv.cells }, history, ev({}));
    expect(r.revealCheck).toBe("chain");
    expect(r.nauarchFleet?.length).toBe(10);
  });

  it("ignores a board the harbour hands over before it is revealed on chain", () => {
    const rv = revealArgs(his, 1);
    const r = buildReport({ ...game, revealed_b: false }, history, ev({ reveal: { cells: rv.cells, salts: rv.salts, tx: null } }));
    expect(r.revealCheck).toBeNull();
    expect(r.nauarchFleet).toBeNull();
  });
});

describe("verify report for a duel", () => {
  it("trusts only the realm for both captains and ignores any server evidence", () => {
    const duel = { id: 2, a: ME, b: "g1g975h6gdx5mryeac72h6lj2nzygugxhye65gfe", mode: "PvP", root_b: "00".repeat(32) } as GameView;
    const r = buildReport(duel, [{ n: 0, by: ME, index: 3, result: "Hit", block: 1, source: "Player" }], { root: null, answers: [{ idx: 3, cell: 0, salt: "00", proof: [], tx: null }], reveal: null, moves: [], sunk: [], aims: [] });
    expect(r.shots[0]?.proof).toBe("chain");
    expect(r.moves).toEqual([]);
    expect(r.revealCheck).toBeNull();
  });
});

describe("sunk announcements", () => {
  it("must match ships of the revealed fleet", async () => {
    const { sunkAgainst } = await import("./verify");
    const fleet = [[0, 1], [55], [20, 30, 40]];
    expect(sunkAgainst([], fleet)).toBeNull();
    expect(sunkAgainst([[1, 0], [55]], fleet)).toBe("ok");
    expect(sunkAgainst([[0]], fleet)).toBe("bad");
    expect(sunkAgainst([[55]], null)).toBe("chain");
  });
});
