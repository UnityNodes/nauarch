import { describe, expect, it } from "vitest";
import { NICK_HINT, NICK_MAX, validNickname } from "./nickname";

describe("nickname rules mirror the realm", () => {
  it.each(["Bob", "Old Salt", "sea-dog_7", "A".repeat(NICK_MAX)])("accepts %s", (n) => {
    expect(validNickname(n)).toBe(true);
  });

  it.each(["ab", "A".repeat(NICK_MAX + 1), "1abc", "_abc", "g1foo", "G1x2", " Bob", "Bob ", "Old  Salt", "Bob!"])("rejects %s", (n) => {
    expect(validNickname(n)).toBe(false);
  });

  it("states the rules in the hint", () => {
    expect(NICK_HINT).toContain(String(NICK_MAX));
  });
});
