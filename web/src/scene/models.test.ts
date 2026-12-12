import { afterEach, describe, expect, it, vi } from "vitest";
import { battleUrl, fleetUrl } from "./assetUrl";
import { battleModels } from "./models";

describe("battleModels", () => {
  it("loads only the hull sets in play", () => {
    const names = battleModels(["brine"], null);
    expect(names.filter((n) => n.startsWith("fleet/")).sort()).toEqual(["fleet/ship-1", "fleet/ship-2", "fleet/ship-3", "fleet/ship-4"]);
  });

  it("adds the rank flagship once and never repeats a model", () => {
    const names = battleModels(["brine", "pirate", "nauarch"], "fleet/ship-5");
    expect(names).toContain("fleet/ship-5");
    expect(names).toContain("fleet/nauarch-1");
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("fleetUrl", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("serves the light fleet to touch screens", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("coarse") }));
    expect(fleetUrl("fleet/ship-4")).toContain("fleet-lite/ship-4");
  });

  it("keeps the full fleet on a desktop and leaves other models alone", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    expect(fleetUrl("fleet/ship-4")).toContain("fleet/ship-4");
    expect(fleetUrl("fleet/ship-4")).not.toContain("fleet-lite");
    expect(fleetUrl("harbour/tavern")).toContain("harbour/tavern");
  });
});

describe("battleUrl", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("serves the light fleet to every screen, desktop included", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    expect(battleUrl("fleet/ship-4")).toContain("fleet-lite/ship-4");
    expect(battleUrl("harbour/tavern")).toContain("harbour/tavern");
  });
});
