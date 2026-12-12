import { describe, expect, test } from "vitest";
import { ISLANDS } from "@/world/world";
import { aground, freeWater, holdCourse, keelDepth, rams } from "./collide";

describe("chart collisions", () => {
  const isle = ISLANDS[0]!;
  const open = { x: isle.x, y: isle.y + isle.radius * 2.2 };

  test("a ship sailing onto an island runs aground", () => {
    const shore = { x: isle.x, y: isle.y + isle.radius * 0.5 };
    expect(aground(open, shore, -Math.PI / 2, 30)).toBe(true);
  });

  test("open water lets the ship through", () => {
    expect(aground(open, { x: open.x + 5, y: open.y + 5 }, Math.PI / 4, 30)).toBe(false);
  });

  test("a ship stranded in the shallows may still back out", () => {
    const shore = { x: isle.x, y: isle.y + isle.radius * 0.5 };
    const out = { x: isle.x, y: isle.y + isle.radius * 1.6 };
    expect(aground(shore, out, Math.PI / 2, 30)).toBe(false);
  });

  test("closing on another hull is blocked, sailing away is not", () => {
    const other = [{ x: 100, y: 100, len: 38 }];
    expect(rams({ x: 160, y: 100 }, { x: 120, y: 100 }, 30, other)).toBe(true);
    expect(rams({ x: 120, y: 100 }, { x: 125, y: 100 }, 30, other)).toBe(false);
  });

  test("a ship nosed into the shore keeps a course that leads back to open water", () => {
    const shore = { x: isle.x, y: isle.y + isle.radius * 0.8 };
    expect(holdCourse(shore, { x: isle.x, y: isle.y + isle.radius * 3 }, 30, [])).toBe(true);
  });

  test("a course across the island is given up at the shore", () => {
    let shore = open;
    for (let y = open.y; y > isle.y; y -= 2) {
      const next = { x: isle.x, y };
      if (!holdCourse(next, { x: isle.x, y: isle.y - isle.radius * 3 }, 30, [])) break;
      shore = next;
    }
    expect(shore.y).toBeGreaterThan(isle.y);
    expect(holdCourse({ x: isle.x, y: shore.y - 2 }, { x: isle.x, y: isle.y - isle.radius * 3 }, 30, [])).toBe(false);
  });

  test("a ship left on dry land after the coast moved is set back in open water", () => {
    const land = { x: isle.x, y: isle.y };
    const water = freeWater(land, -Math.PI / 2, 30);
    expect(keelDepth(water, -Math.PI / 2, 30)).toBeLessThan(-3);
    expect(Math.hypot(water.x - land.x, water.y - land.y)).toBeLessThan(isle.radius * 2);
  });

  test("a ship already in open water stays where it is", () => {
    expect(freeWater(open, 0, 30)).toEqual(open);
  });

  test("a ship stranded on land may sail down to the water but not further inland", () => {
    const land = { x: isle.x, y: isle.y + isle.radius * 0.3 };
    expect(aground(land, { x: land.x, y: land.y + 4 }, Math.PI / 2, 30)).toBe(false);
    expect(aground(land, { x: land.x, y: land.y - 4 }, -Math.PI / 2, 30)).toBe(true);
  });
});
