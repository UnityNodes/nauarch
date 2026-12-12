import { describe, expect, it } from "vitest";
import { barkeepJob, daysLeft, jobMode, podiumPlace, seasonSpan, timeLeftText, type BountyBoard, type SeasonView } from "./season";

const season = (by_xp: string[]): SeasonView => ({
  season: 9,
  current: 9,
  height: 150,
  starts_at: 100,
  ends_at: 240,
  podium: ["season-gold", "season-silver", "season-bronze"],
  by_xp: by_xp.map((account) => ({ account, name: account, xp: 1, duel_wins: 0, bounties: 0, battles: 1 })),
  by_duels: [],
});

describe("season", () => {
  it("counts the days left from the block heights", () => {
    expect(daysLeft(season([]), 7)).toBeCloseTo(4.5);
    expect(daysLeft({ height: 300, starts_at: 100, ends_at: 240 }, 7)).toBe(0);
  });

  it("writes the time left for people", () => {
    expect(timeLeftText(4.5)).toBe("4d 12h left");
    expect(timeLeftText(0.5)).toBe("12h 0m left");
    expect(timeLeftText(2.9999)).toBe("3d 0h left");
    expect(timeLeftText(1 / 24 - 0.000001)).toBe("1h 0m left");
    expect(timeLeftText(0.001)).toBe("1m left");
  });

  it("finds a captain only on the podium", () => {
    const s = season(["a", "b", "c", "d"]);
    expect(podiumPlace(s, "b")).toBe(1);
    expect(podiumPlace(s, "d")).toBe(-1);
    expect(podiumPlace(s, "z")).toBe(-1);
  });
});

describe("the barkeep's job", () => {
  const bounty = (kind: string, done_in: number | null = null) => ({ kind, title: kind, note: "n", gold: 10, xp: 5, done_in });
  const board = (day: number, bounties: BountyBoard["bounties"]): BountyBoard => ({ day, height: 1, ends_at: 2, bounties });

  it("offers one open bounty, turning with the day", () => {
    const list = [bounty("a"), bounty("b"), bounty("c")];
    expect(barkeepJob(board(0, list))?.kind).toBe("a");
    expect(barkeepJob(board(4, list))?.kind).toBe("b");
  });

  it("skips bounties already claimed", () => {
    expect(barkeepJob(board(0, [bounty("a", 3), bounty("b")]))?.kind).toBe("b");
  });

  it("has nothing to offer on an empty board", () => {
    expect(barkeepJob(board(2, []))).toBeNull();
  });

  it("the barkeep's duel job sends you to a friend, every other job to the Nauarch's ladder", () => {
    expect(jobMode("duel")).toBe("friend");
    expect(jobMode("nauarch")).toBe("nauarch");
    expect(jobMode("swift")).toBe("nauarch");
    expect(jobMode(null)).toBe("nauarch");
  });
});

describe("season span", () => {
  it("names the season by the dates it runs, counted from the chain height", () => {
    const now = Date.UTC(2026, 11, 1, 12);
    expect(seasonSpan({ height: 150, starts_at: 100, ends_at: 800 }, 7, now)).toBe("Dec 1 – Dec 8");
  });
});
