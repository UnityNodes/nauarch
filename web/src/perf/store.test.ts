import { describe as suite, expect, it } from "vitest";
import { describe, FrameMeter, perfEnabled, summarize } from "./store";

suite("perf meter", () => {
  it("averages frames and finds the 1% low", () => {
    const frames = [...Array<number>(99).fill(1 / 60), 1 / 10];
    const s = summarize(frames);
    expect(s.fps).toBeGreaterThan(50);
    expect(s.low).toBeCloseTo(10, 0);
  });

  it("ignores bogus frame times and keeps a rolling window", () => {
    const m = new FrameMeter();
    m.tick(0);
    m.tick(5);
    for (let i = 0; i < 60 * 40; i++) m.tick(1 / 60);
    expect(m.read().fps).toBeCloseTo(60, 0);
    expect(m.elapsed).toBeCloseTo(40, 0);
  });

  it("turns on with ?perf and copies as plain text", () => {
    expect(perfEnabled("?perf")).toBe(true);
    expect(perfEnabled("?x=1")).toBe(false);
    expect(describe([{ source: "battle", fps: 58.4, low: 41, ms: 17.1, calls: 310, triangles: 90000, dpr: 1.5, quality: "high", gpu: "Adreno 740", seconds: 30 }], "phone")).toContain("battle: 58 fps, 1% low 41");
  });
});
