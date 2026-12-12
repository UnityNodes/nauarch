import { describe, expect, it } from "vitest";
import { flagshipFor } from "./flagship";

describe("flagship in battle", () => {
  it("gives an admiral the gilded flagship and leaves other ranks with the fleet's own ship", () => {
    expect(flagshipFor("Admiral")).toBe("fleet/ship-5");
    expect(flagshipFor("Captain")).toBeNull();
    expect(flagshipFor(null)).toBeNull();
  });
});
