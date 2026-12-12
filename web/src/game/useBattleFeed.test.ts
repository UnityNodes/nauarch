import { describe, expect, it } from "vitest";
import { huntNote, shipName } from "./useBattleFeed";

describe("battle feed", () => {
  const heat = Array.from({ length: 100 }, (_, i) => (i < 20 ? 20 - i : 0));

  it("says he hunts from the map only when his own plan says so", () => {
    expect(huntNote(heat, 40, 0, "chart")).toBe("Hunting from the Admiralty map · A1 · 50% of fleets sat here");
    expect(huntNote(heat, 40, 0, "density")).toBe("A1 · 50% of fleets sat here");
    expect(huntNote(heat, 40, 0, null)).toBe("A1 · 50% of fleets sat here");
    expect(huntNote(null, 0, 0, "chart")).toBe("Hunting from the Admiralty map · A1");
  });

  it("reports cold water as a fact and stays quiet without a map", () => {
    expect(huntNote(heat, 40, 77, null)).toBe("H8 · no fleet on the Admiralty map sat here");
    expect(huntNote(null, 40, 0, null)).toBeNull();
    expect(huntNote(heat, 0, 0, null)).toBeNull();
  });

  it("names ships by length", () => {
    expect(shipName(4)).toBe("Man-of-war");
    expect(shipName(1)).toBe("Sloop");
    expect(shipName(7)).toBe("Ship");
  });
});
