import { describe, expect, it } from "vitest";
import type { GameView, ShotView } from "@/lib/views";
import { buildReplay, findShowcases, isShowcase, pageStarts } from "./replay";

const game = (over: Partial<GameView> = {}): GameView => ({
  id: 7, mode: "VsNauarch", a: "g10xcqpzrky6eff2g52qdye53xkk9jxkvrjuxlp8", b: "g1a0qwuze2h85zw7nqpsj3ga0z9geyrgwpyrm3m2", root_a: "aa", root_b: "bb", status: "Finished", turn: "g10xcqpzrky6eff2g52qdye53xkk9jxkvrjuxlp8",
  deadline_block: 0, winner: "g1a0qwuze2h85zw7nqpsj3ga0z9geyrgwpyrm3m2", finish_reason: "FleetSunk", hits_on_a: 20, hits_on_b: 3, shots: 4, pending_index: null,
  revealed_a: true, revealed_b: true, created_block: 1, stake: "10", ...over,
});

const shot = (n: number, by: string, index: number, result: ShotView["result"]): ShotView => ({ n, by, index, result, block: n, source: by === game().b ? "Model" : "Player" });

describe("replay", () => {
  it("shows only battles the Nauarch won by sinking the fleet, with his board revealed", () => {
    expect(isShowcase(game())).toBe(true);
    expect(isShowcase(game({ winner: "g10xcqpzrky6eff2g52qdye53xkk9jxkvrjuxlp8" }))).toBe(false);
    expect(isShowcase(game({ finish_reason: "Resigned" }))).toBe(false);
    expect(isShowcase(game({ revealed_b: false }))).toBe(false);
    expect(isShowcase(game({ mode: "PvP" }))).toBe(false);
  });

  it("rebuilds the captain's ships from his hits and rushes the captain's misses", () => {
    const g = game();
    const r = buildReplay(g, [shot(2, g.b, 1, "Hit"), shot(1, g.a, 50, "Miss"), shot(3, g.b, 0, "Hit"), shot(4, g.a, 51, "Hit")], null);
    expect(r.history.map((s) => s.n)).toEqual([1, 2, 3, 4]);
    expect(r.captainShips).toEqual([[0, 1]]);
    expect(r.delays[0]).toBeLessThan(r.delays[1] as number);
    expect(r.delays[3]).toBe(r.delays[1]);
    expect(r.nauarchShips).toBeNull();
  });

  it("walks back through every page of games, newest first", () => {
    expect(pageStarts(1)).toEqual([1]);
    expect(pageStarts(3)).toEqual([1]);
    expect(pageStarts(250)).toEqual([201, 151, 101, 51, 1]);
  });

  it("finds a showcase battle even when the latest hundred battles were all abandoned", async () => {
    const abandoned = (id: number) => ({ id, mode: "VsNauarch", status: "Finished", winner: "n", b: "n", finish_reason: "Timeout", revealed_b: true });
    const won = (id: number) => ({ ...abandoned(id), finish_reason: "FleetSunk" });
    const viewer = {
      view: async <T,>(_m: string, args?: object): Promise<T> => {
        const from = (args as { from_id: number }).from_id;
        const ids = Array.from({ length: 100 }, (_, i) => from + i).filter((id) => id <= 250);
        return ids.map((id) => (id === 35 || id === 40 ? won(id) : abandoned(id))) as T;
      },
    };
    const found = await findShowcases(viewer, 250, 2);
    expect(found.map((g) => g.id)).toEqual([40, 35]);
  });
});
