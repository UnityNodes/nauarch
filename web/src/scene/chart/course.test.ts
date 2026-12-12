import { describe, expect, test } from "vitest";
import { PLACES } from "@/world/world";
import { harbourFor, plotCourse } from "./course";
import { ISLES, toChart } from "./shape";

describe("course", () => {
  const inn = ISLES.find((i) => i.kind === "inn")!;
  const gnomes = PLACES.find((p) => p.kind === "gnomes")!;

  test("a tap on an island with a landmark sails to that landmark", () => {
    expect(harbourFor(toChart(inn.x, inn.z), PLACES)).toEqual(gnomes);
  });

  test("a tap on open water sails right there", () => {
    const water = { x: gnomes.x, y: gnomes.y };
    expect(harbourFor(water, PLACES)).toBe(water);
  });

  test("a course to the far side of an island goes around it", () => {
    const c = toChart(inn.x, inn.z);
    const r = inn.r / 1.5;
    const legs = plotCourse({ x: c.x + r * 2.5, y: c.y }, { x: c.x - r * 2.5, y: c.y });
    expect(legs.length).toBeGreaterThan(1);
    expect(legs[legs.length - 1]).toEqual({ x: c.x - r * 2.5, y: c.y });
  });
});
