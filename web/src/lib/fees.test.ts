import { describe, expect, it } from "vitest";
import { battleCost, costLine, gnot } from "./fees";

describe("battle cost", () => {
  it("prices opening a battle and each move from the chain's own prices", () => {
    const c = battleCost({ gasUgnot: 1, gasUnits: 1000, storageUgnotPerByte: 100 });
    expect(c.openUgnot).toBe(30_000 + 1_109_600);
    expect(c.moveUgnot).toBe(16_000);
    expect(costLine(c)).toBe("Paid from your wallet: about 1.14 GNOT to open the battle, most of it a storage deposit, then about 0.016 GNOT a move.");
  });

  it("writes small and large amounts readably", () => {
    expect(gnot(16_000)).toBe("0.016 GNOT");
    expect(gnot(1_139_600)).toBe("1.14 GNOT");
  });
});
