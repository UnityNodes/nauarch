import { describe, expect, test } from "vitest";
import { GROVE_LOW, groves, SITE_ROOM } from "./groves";
import { chartShape, ISLES } from "./shape";
import { sites } from "./sites";

describe("island groves", () => {
  const trees = groves();

  test("every island gets some trees", () => {
    expect(trees.length).toBeGreaterThan(ISLES.length * 3);
  });

  test("trees grow on dry land, never in the water", () => {
    for (const t of trees) expect(chartShape(t.x, t.z)).toBeGreaterThanOrEqual(GROVE_LOW);
  });

  test("trees keep clear of houses and landmarks", () => {
    for (const t of trees) for (const s of sites()) expect(Math.hypot(s.x - t.x, s.z - t.z)).toBeGreaterThanOrEqual(SITE_ROOM);
  });

  test("the same chart grows the same trees every time", () => {
    expect(groves()).toEqual(trees);
  });
});
