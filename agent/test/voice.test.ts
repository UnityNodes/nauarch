import { strict as assert } from "node:assert";
import { test } from "node:test";
import { Voice } from "../src/voice.js";

const offline = new Voice({ url: null, key: null, model: null, timeoutMs: 1000 }, () => 0);
const at = (tier: number, moment: "challenge" | "lost") => offline.fallback({ battle: 1, moment, cell: null, hitsGiven: 0, hitsTaken: 0, boards: 0, tier });

test("each captain on the ladder speaks in his own voice", () => {
  assert.match(at(0, "challenge"), /Brack/);
  assert.match(at(1, "challenge"), /Hale/);
  assert.match(at(2, "challenge"), /Sorn/);
  assert.equal(new Set([0, 1, 2, 3].map((t) => at(t, "challenge"))).size, 4);
});

test("a beaten captain points the way to the next rung", () => {
  assert.match(at(0, "lost") + at(1, "lost"), /Commodore|Vice-Admiral/);
});

const ctx = { battle: 1, moment: "won" as const, cell: null, hitsGiven: 0, hitsTaken: 0, boards: 0, tier: 3 };

function modelReplying(content: string | null): Voice {
  globalThis.fetch = (async () =>
    content === null ? new Response("down", { status: 503 }) : Response.json({ choices: [{ message: { content } }] })) as typeof fetch;
  return new Voice({ url: "http://model.test", key: "k", model: "m", timeoutMs: 1000 }, () => 0);
}

test("a line is labelled Model only when the model wrote it", async () => {
  assert.equal((await offline.line(ctx)).source, "Builtin");
  assert.deepEqual(await modelReplying("The sea is mine.").line(ctx), { text: "The sea is mine.", source: "Model" });
  assert.equal((await modelReplying(null).line(ctx)).source, "Builtin");
});

test("a model line longer than the realm's 240 bytes falls back to the logbook", async () => {
  const wide = "—".repeat(81);
  const r = await modelReplying(wide).line(ctx);
  assert.equal(r.source, "Builtin");
  assert.ok(new TextEncoder().encode(r.text).length <= 240);
});

test("every captain has a line for a win or a loss on the clock", () => {
  for (const tier of [0, 1, 2, 3]) {
    for (const moment of ["won-other", "lost-other"] as const) {
      assert.ok(offline.fallback({ ...ctx, moment, tier }).length > 0);
    }
  }
});
