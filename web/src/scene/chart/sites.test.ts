import { describe, expect, test } from "vitest";
import { baseShape, chartShape, ISLES } from "./shape";
import { sites } from "./sites";

const HALF: Readonly<Record<string, readonly [number, number]>> = { house: [4.5, 3.6], bar: [10, 7], lighthouse: [6, 6], keep: [6.2, 6.2], fort: [30, 30], tavern: [12.5, 9], yard: [16, 10], hideout: [8, 5] };
const FLAT = 0.3;

describe("chart building sites", () => {
  test("every building stands on levelled ground above the sea", () => {
    const all = sites();
    expect(all.filter((s) => s.model === "house").length).toBeGreaterThanOrEqual(5);
    for (const s of all) {
      const [hx, hz] = HALF[s.model] ?? [5, 5];
      const c = Math.cos(s.yaw);
      const n = Math.sin(s.yaw);
      const ground = [[hx, hz], [-hx, hz], [hx, -hz], [-hx, -hz], [0, 0]].map(([x = 0, z = 0]) => chartShape(s.x + x * c + z * n, s.z - x * n + z * c));
      expect(s.y).toBeGreaterThan(1);
      for (const g of ground) expect(Math.abs(g - s.y)).toBeLessThan(FLAT);
    }
  });

  test("the Admiralty fort stands on its island's high ground, not down in a valley", () => {
    const isle = ISLES.find((i) => i.kind === "fort");
    const fort = sites().find((s) => s.model === "fort");
    expect(isle && fort).toBeTruthy();
    if (!isle || !fort) return;
    let peak = -Infinity;
    for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) peak = Math.max(peak, baseShape(isle.x + (i / 20) * isle.r, isle.z + (j / 20) * isle.r));
    expect(fort.y).toBeGreaterThan(peak * 0.6);
  });

  test("every new landmark island has its building", () => {
    const models = sites().map((s) => s.model);
    for (const m of ["tavern", "yard", "hideout"] as const) expect(models).toContain(m);
    expect(models.filter((m) => m === "lighthouse").length).toBe(2);
  });

  test("houses keep their distance from each other", () => {
    const houses = sites().filter((s) => s.model === "house");
    for (const a of houses) for (const b of houses) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(20);
  });
});
