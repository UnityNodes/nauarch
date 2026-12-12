import { describe, expect, test } from "vitest";
import { lockNote, tierOf, tiersOf, unlocked } from "./ladder";

describe("the Nauarch's ladder", () => {
  test("the realm's ladder wins over the built-in names", () => {
    const tiers = [0, 1, 2, 3].map((tier) => ({ tier, title: `T${tier}`, name: `N${tier}`, entry: String(tier + 1), bounty: String(tier * 10) }));
    const t = { account: "", balance: "0", entry: "4", bounty: "30", threshold: "500", tiers };
    expect(tierOf(t, 2).name).toBe("N2");
    expect(tiersOf(null).map((x) => x.title)).toEqual(["Lieutenant", "Commodore", "Vice-Admiral", "Nauarch"]);
  });

  test("a rung opens only once the one below is beaten", () => {
    expect(unlocked(0, 0)).toBe(true);
    expect(unlocked(0, 1)).toBe(false);
    expect(unlocked(2, 2)).toBe(true);
    expect(lockNote(null, 1)).toBe("Beat Lieutenant Brack first");
  });
});
