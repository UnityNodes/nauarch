import { describe, expect, it } from "vitest";
import { gnotText, prizeHeadline, prizeRules } from "./prize";

describe("season prize", () => {
  it("writes ugnot as GNOT without losing small amounts", () => {
    expect(gnotText(3_000_000)).toBe("3 GNOT");
    expect(gnotText(1_500_000)).toBe("1.5 GNOT");
    expect(gnotText(250)).toBe("0.00025 GNOT");
    expect(gnotText(0)).toBe("0 GNOT");
  });

  it("says nothing on a realm without prizes and the plain truth otherwise", () => {
    expect(prizeHeadline({})).toBeNull();
    expect(prizeHeadline({ prize: 0, prize_fund: 2_000_000 })).toBe("No GNOT prize is set for this season. The open prize fund holds 2 GNOT.");
    expect(prizeHeadline({ prize: 6_000_000, prize_paid: false })).toBe("6 GNOT prize, fixed before the season began.");
    expect(prizeHeadline({ prize: 6_000_000, prize_paid: true })).toMatch(/settled/);
  });

  it("states the wins a captain needs from the realm's own number", () => {
    expect(prizeRules({ prize_min_wins: 4 })).toContain("needs 4 such wins");
    expect(prizeRules({})).toContain("costs no GNOT");
  });
});
