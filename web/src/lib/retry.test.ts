import { describe, expect, test } from "vitest";
import { retrying } from "./retry";

describe("reading through a busy first load", () => {
  test("a read that fails twice and then answers is not reported as lost", async () => {
    let calls = 0;
    const answer = await retrying(async () => {
      calls += 1;
      if (calls < 3) throw new Error("timed out");
      return "ledger";
    }, 3, 1);
    expect(answer).toBe("ledger");
    expect(calls).toBe(3);
  });

  test("a read that never answers still fails after the last try", async () => {
    let calls = 0;
    await expect(retrying(async () => {
      calls += 1;
      throw new Error("down");
    }, 3, 1)).rejects.toThrow("down");
    expect(calls).toBe(3);
  });
});
