import { describe, expect, it } from "vitest";
import { advance, emptyQueue, enqueue, holdFor, MAX_WAITING } from "./calloutQueue";

describe("callout queue", () => {
  it("shows the first callout at once and keeps the next one waiting", () => {
    const q = enqueue(enqueue(emptyQueue<string>(), "You missed"), "The Nauarch hits you");
    expect(q.shown).toBe("You missed");
    expect(q.waiting).toEqual(["The Nauarch hits you"]);
  });

  it("moves to the waiting callout when the shown one ends", () => {
    const q = advance(enqueue(enqueue(emptyQueue<string>(), "a"), "b"));
    expect(q).toEqual({ shown: "b", waiting: [] });
    expect(advance(q)).toEqual({ shown: null, waiting: [] });
  });

  it("shortens the hold only while something waits", () => {
    const one = enqueue(emptyQueue<string>(), "a");
    expect(holdFor(one, 1600, 1100)).toBe(1600);
    expect(holdFor(enqueue(one, "b"), 1600, 1100)).toBe(1100);
  });

  it("drops the oldest waiting callouts past the cap", () => {
    let q = enqueue(emptyQueue<number>(), 0);
    for (let i = 1; i <= MAX_WAITING + 2; i++) q = enqueue(q, i);
    expect(q.shown).toBe(0);
    expect(q.waiting).toEqual([3, 4, 5]);
  });
});
