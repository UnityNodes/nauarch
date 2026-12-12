import { describe, expect, test } from "vitest";
import { ENCOUNTER, PLACES, START, WORLD_H, WORLD_W, type Helm, type Vec } from "@/world/world";
import { freeWater, keelDepth, SHOAL } from "./collide";
import { ISLES, toChart } from "./shape";
import { startCourse, nextLeg } from "./course";
import { sail } from "./helm";

const LENGTH = 48;
const DT = 1 / 30;
const FRAMES = 30 * 120;

function voyage(from: Vec, to: Vec): Helm {
  let c = startCourse({ pos: freeWater(from, 0, LENGTH), heading: 0, target: null }, to);
  let side = 0;
  for (let i = 0; i < FRAMES && c.helm.target; i++) {
    const v = sail(c.helm, DT, LENGTH, [], side);
    c = nextLeg({ helm: v.helm, legs: c.legs });
    side = v.side;
  }
  return c.helm;
}

describe("sailing the chart", () => {
  test.each(PLACES.map((p) => [p.name, p] as const))("from the start a ship reaches %s", (_, place) => {
    const end = voyage(START, place);
    expect(Math.hypot(end.pos.x - place.x, end.pos.y - place.y)).toBeLessThan(ENCOUNTER);
  });

  test.each(PLACES.map((p) => [p.name, p] as const))("from Port Brine a ship reaches %s", (_, place) => {
    const port = PLACES[0]!;
    const end = voyage({ x: port.x - 20, y: port.y - 40 }, place);
    expect(Math.hypot(end.pos.x - place.x, end.pos.y - place.y)).toBeLessThan(ENCOUNTER);
  });

  const LANDMARKS = ["gnomes", "beacon", "shipyard", "smugglers"] as const;

  test.each(LANDMARKS)("the %s landmark sits in open water off its own island", (kind) => {
    const place = PLACES.find((p) => p.kind === kind);
    expect(place).toBeDefined();
    expect(keelDepth(place as Vec, 0, LENGTH)).toBeLessThan(-12);
  });

  test.each(LANDMARKS)("a ship sails from landmark to landmark and reaches the %s", (kind) => {
    const place = PLACES.find((p) => p.kind === kind) as Vec;
    const from = PLACES.find((p) => p.kind === LANDMARKS[(LANDMARKS.indexOf(kind) + 1) % LANDMARKS.length]) as Vec;
    const end = voyage(from, place);
    expect(Math.hypot(end.pos.x - place.x, end.pos.y - place.y)).toBeLessThan(ENCOUNTER);
  });

  const GRID = 400;
  const ARRIVED = 20;
  const OPEN = -12;
  const marks: Vec[] = [];
  for (let x = GRID / 2; x < WORLD_W; x += GRID) for (let y = GRID / 2; y < WORLD_H; y += GRID) if (keelDepth({ x, y }, 0, LENGTH) < OPEN) marks.push({ x, y });

  test("a ship reaches every open-water mark on the chart", () => {
    const missed = marks.filter((m) => {
      const end = voyage(START, m);
      return Math.hypot(end.pos.x - m.x, end.pos.y - m.y) > ARRIVED;
    });
    expect(marks.length).toBeGreaterThan(20);
    expect(missed).toEqual([]);
  });

  test("a ship at rest comes about to a mark astern within two seconds", () => {
    const at = freeWater(START, 0, LENGTH);
    const helm: Helm = { pos: at, heading: 0, target: { x: at.x - 300, y: at.y } };
    const HELM_PACE = 0.6;
    const SLOW = 0.02;
    let h = helm;
    for (let i = 0; i < 60; i++) h = sail(h, DT * SLOW, LENGTH, [], 0, DT * HELM_PACE).helm;
    expect(Math.abs(Math.atan2(Math.sin(h.heading - Math.PI), Math.cos(h.heading - Math.PI)))).toBeLessThan(0.2);
  });
  const BEARINGS = 16;

  test.each(ISLES.map((isle, n) => [n, isle] as const))("a ship ordered onto island %i stays in the water", (_, isle) => {
    const centre = toChart(isle.x, isle.z);
    const reach = (isle.r / 1.5) * 2.6;
    const onLand: number[] = [];
    for (let b = 0; b < BEARINGS; b++) {
      const a = (b / BEARINGS) * Math.PI * 2;
      let h: Helm = { pos: freeWater({ x: centre.x + Math.cos(a) * reach, y: centre.y + Math.sin(a) * reach }, a + Math.PI, LENGTH), heading: a + Math.PI, target: centre };
      let side = 0;
      let worst = -Infinity;
      for (let i = 0; i < FRAMES / 4 && h.target; i++) {
        const v = sail(h, DT, LENGTH, [], side);
        h = v.helm;
        side = v.side;
        worst = Math.max(worst, keelDepth(h.pos, h.heading, LENGTH));
      }
      if (worst > SHOAL) onLand.push(Math.round(worst));
    }
    expect(onLand).toEqual([]);
  });
});
