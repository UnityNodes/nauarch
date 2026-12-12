import { describe, expect, test } from "vitest";
import { dprRange, stepDpr } from "./adaptiveDpr";

describe("adaptive render resolution", () => {
  test("a sharp phone screen starts well above the old quarter resolution", () => {
    const r = dprRange(true, false, 3);
    expect(r.start).toBeGreaterThanOrEqual(1.25);
    expect(r.min).toBeGreaterThanOrEqual(0.75);
  });

  test("never renders above the screen's own pixel density", () => {
    const r = dprRange(true, false, 1);
    expect(r.start).toBe(1);
    expect(r.max).toBe(1);
  });

  test("steps down when frames drop and back up when they recover, within the range", () => {
    const r = dprRange(false, false, 2);
    const down = stepDpr(r.start, r, -1);
    expect(down).toBeLessThan(r.start);
    expect(stepDpr(down, r, 1)).toBe(r.start);
    let d = r.start;
    for (let i = 0; i < 10; i++) d = stepDpr(d, r, -1);
    expect(d).toBe(r.min);
    for (let i = 0; i < 10; i++) d = stepDpr(d, r, 1);
    expect(d).toBe(r.max);
  });

  test("the lite mode keeps its fixed low resolution", () => {
    const r = dprRange(true, true, 3);
    expect(stepDpr(r.start, r, 1)).toBe(r.start);
  });
});
