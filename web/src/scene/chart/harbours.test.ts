import { describe, expect, it } from "vitest";
import { PLACES } from "@/world/world";
import { keelDepth, SHOAL } from "./collide";
import { placeNear } from "./harbours";
import { CHART_SCALE, ISLES, toChart } from "./shape";

const LONGEST = 56;
const BEARINGS = 36;

function shoreStop(c: { x: number; y: number; r: number }, a: number): { x: number; y: number } {
  for (let r = c.r * 1.8; r > 0; r -= 2) {
    const at = { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r };
    if (keelDepth({ x: at.x - Math.cos(a) * 2, y: at.y - Math.sin(a) * 2 }, a + Math.PI, LONGEST) > SHOAL) return at;
  }
  return c;
}

describe("harbours", () => {
  it("opens a place's menu from any side of its island's shore", () => {
    for (const p of PLACES.filter((q) => q.kind !== "wreck")) {
      const isle = ISLES.map((i) => ({ ...toChart(i.x, i.z), r: i.r / CHART_SCALE })).reduce((a, b) => (Math.hypot(a.x - p.x, a.y - p.y) < Math.hypot(b.x - p.x, b.y - p.y) ? a : b));
      for (let b = 0; b < BEARINGS; b++) expect(placeNear(shoreStop(isle, (b / BEARINGS) * Math.PI * 2))?.kind, `${p.name} @${b * 10}°`).toBe(p.kind);
    }
  });

  it("still opens at the place itself and stays quiet in open sea", () => {
    for (const p of PLACES) expect(placeNear(p)?.kind).toBe(p.kind);
    expect(placeNear({ x: 1500, y: 1300 })).toBeNull();
    expect(placeNear({ x: 2000, y: 2350 })).toBeNull();
  });
});
