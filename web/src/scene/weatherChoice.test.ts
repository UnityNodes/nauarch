import { describe, expect, it } from "vitest";
import { moodFor, randomSeaDay, SEA_DAYS, seaDayForBattle } from "./weatherChoice";

describe("sea day for a battle", () => {
  it("follows the battle id once there is one and the pick before that", () => {
    expect(seaDayForBattle(41, 0)).toBe(seaDayForBattle(41, 3));
    expect(seaDayForBattle(41, 0)).toBe(41 % SEA_DAYS.length);
    expect(seaDayForBattle(null, 2)).toBe(2);
  });

  it("picks every day across consecutive battles", () => {
    const seen = new Set(Array.from({ length: SEA_DAYS.length }, (_, i) => seaDayForBattle(100 + i, 0)));
    expect(seen.size).toBe(SEA_DAYS.length);
  });

  it("stays inside the list for any random draw", () => {
    expect(randomSeaDay(() => 0)).toBe(0);
    expect(randomSeaDay(() => 0.999)).toBe(SEA_DAYS.length - 1);
  });

  it("gives a mood for every day and squall by default", () => {
    expect(moodFor(null)).toBe("squall");
    expect(moodFor(2)).toBe("gale");
    expect(moodFor(-3)).toBe(SEA_DAYS[3]);
  });
});
