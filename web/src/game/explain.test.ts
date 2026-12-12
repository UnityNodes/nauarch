import { describe, expect, it } from "vitest";
import { aimFor, explainAim } from "./explain";

describe("explaining the Nauarch's shots", () => {
  it("says why he fired, with the share when it came from a map", () => {
    expect(explainAim({ cell: 11, plan: "profile", share: 0.75, at: 1 })).toBe("B2: he remembers you. You hid a ship here in 75% of your boards he has studied.");
    expect(explainAim({ cell: 2, plan: "chart", share: 0.71, at: 1 })).toContain("71% of captains' fleets");
    expect(explainAim({ cell: 0, plan: "finish", share: 0, at: 1 })).toContain("finishing your wounded ship");
    expect(explainAim({ cell: 0, plan: "density", share: 0, at: 1 })).toContain("open-water odds");
  });

  it("speaks about the captain, not to the reader, on public pages", () => {
    for (const plan of ["finish", "profile", "density", "chart"] as const) {
      const line = explainAim({ cell: 11, plan, share: 0.5, at: 1 }, "public");
      expect(line).not.toMatch(/\byou(r)?\b/i);
    }
    expect(explainAim({ cell: 11, plan: "profile", share: 0.75, at: 1 }, "public")).toBe("B2: he remembers this captain, who hid a ship here in 75% of the boards he has studied.");
  });

  it("finds the reason for a given shot, latest first", () => {
    const aims = [{ cell: 5, plan: "density" as const, share: 0, at: 1 }, { cell: 5, plan: "chart" as const, share: 0.3, at: 2 }];
    expect(aimFor(aims, 5)?.plan).toBe("chart");
    expect(aimFor(aims, 6)).toBeNull();
    expect(aimFor(aims, undefined)).toBeNull();
  });
});
