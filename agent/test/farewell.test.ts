import { strict as assert } from "node:assert";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Admiral } from "../src/admiral.js";
import { newBoard } from "../src/board.js";
import type { Seat } from "../src/chain.js";
import { Journal } from "../src/journal.js";
import { BoardStore } from "../src/store.js";
import { Voice } from "../src/voice.js";

const NAUARCH = "g1lsafesvm5f5tymm3xchldspvqs0q7yudkrcpgp";
const CAPTAIN = "g1p9c6e9w7xz0wuy3vq96wrcamqys3eujskyjm9j";

class FakeSeat implements Seat {
  readonly address = NAUARCH;
  jobs = "";
  game: Record<string, unknown> = { tier: 3, status: "Revealing" };
  readonly calls: string[] = [];
  async eval(expression: string): Promise<string> {
    if (expression === "NauarchJobs()") return this.jobs;
    if (expression.startsWith("GameJSON(")) return JSON.stringify(this.game);
    if (expression === "Heat()") return "0";
    if (expression.startsWith("Marks(")) return "0".repeat(100);
    return "null";
  }
  async height(): Promise<number> {
    return 100;
  }
  async call(method: string, args: readonly string[]): Promise<string> {
    this.calls.push(method === "Speak" ? `Speak ${args[1]}` : method);
    return "tx";
  }
}

function setup(): { seat: FakeSeat; admiral: Admiral } {
  const dir = mkdtempSync(join(tmpdir(), "farewell-"));
  const store = new BoardStore(dir);
  store.save(7, newBoard(() => 0.5));
  const seat = new FakeSeat();
  const voice = new Voice({ url: null, key: null, model: null, timeoutMs: 1000 }, () => 0);
  return { seat, admiral: new Admiral(seat, store, voice, () => undefined, () => 0.5, new Journal(join(dir, "evidence"))) };
}

test("a winning Nauarch says his last line, then opens the board that ends the battle", async () => {
  const { seat, admiral } = setup();
  seat.jobs = "7 2 0 -1 500 1 1 0 0";
  await admiral.tick();
  assert.equal(seat.calls.length, 2);
  assert.match(seat.calls[0] as string, /^Speak /);
  assert.equal(seat.calls[1], "Reveal");
});

test("a losing Nauarch opens his board at once and speaks only when the captain's reveal settles it", async () => {
  const { seat, admiral } = setup();
  seat.jobs = "7 2 0 -1 500 0 1 0 0";
  await admiral.tick();
  assert.deepEqual(seat.calls, ["Reveal"]);
  seat.jobs = "";
  await admiral.tick();
  assert.deepEqual(seat.calls, ["Reveal"]);
  seat.game = { tier: 3, status: "Finished", scored: true, winner: CAPTAIN, finish_reason: "FleetSunk" };
  await admiral.tick();
  assert.equal(seat.calls.length, 2);
  assert.match(seat.calls[1] as string, /^Speak /);
  await admiral.tick();
  assert.equal(seat.calls.length, 2);
});

test("an unscored battle ends without a last line", async () => {
  const { seat, admiral } = setup();
  seat.jobs = "7 3 0 -1 500 1 2 0 0";
  await admiral.tick();
  assert.deepEqual(seat.calls, ["Reveal"]);
});

test("a failing move waits longer before each retry instead of paying a fee every tick", async () => {
  const dir = mkdtempSync(join(tmpdir(), "retry-"));
  const store = new BoardStore(dir);
  store.save(7, newBoard(() => 0.5));
  const seat = new FakeSeat();
  let tries = 0;
  seat.call = async () => {
    tries++;
    throw new Error("out of gas");
  };
  let clock = 1_000_000;
  const voice = new Voice({ url: null, key: null, model: null, timeoutMs: 1000 }, () => 0);
  const admiral = new Admiral(seat, store, voice, () => undefined, () => 0.5, new Journal(join(dir, "evidence")), () => clock);
  seat.jobs = "7 2 0 -1 500 0 1 0 0";
  await admiral.tick();
  assert.equal(tries, 1);
  await admiral.tick();
  assert.equal(tries, 1);
  clock += 2_000;
  await admiral.tick();
  assert.equal(tries, 2);
  clock += 2_000;
  await admiral.tick();
  assert.equal(tries, 2);
  clock += 2_000;
  await admiral.tick();
  assert.equal(tries, 3);
});
