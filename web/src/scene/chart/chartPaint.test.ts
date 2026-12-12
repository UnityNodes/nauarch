import { describe, expect, test } from "vitest";
import { WORLD_H, WORLD_W } from "@/world/world";
import { paintChart } from "./chartPaint";
import { chartShape, ISLES, toChart, toGround } from "./shape";

const W = 180;
const H = 120;
const image = paintChart(chartShape, W, H);

function pixel(x: number, y: number): [number, number, number] {
  const i = Math.min(W - 1, Math.floor((x / WORLD_W) * W));
  const j = Math.min(H - 1, Math.floor((y / WORLD_H) * H));
  const k = (j * W + i) * 4;
  return [image[k] ?? 0, image[k + 1] ?? 0, image[k + 2] ?? 0];
}

describe("minimap chart painting", () => {
  test("open sea is painted blue", () => {
    const [r, , b] = pixel(1500, 1300);
    expect(b).toBeGreaterThan(r + 20);
  });

  test("every island's highest pixel is painted as land, not sea", () => {
    for (const isle of ISLES) {
      const c = toChart(isle.x, isle.z);
      const reach = isle.r / 1.5;
      let best = { k: 0, h: -Infinity };
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) {
          const x = ((i + 0.5) / W) * WORLD_W;
          const y = ((j + 0.5) / H) * WORLD_H;
          if (Math.hypot(x - c.x, y - c.y) > reach) continue;
          const g = toGround({ x, y });
          const h = chartShape(g.x, g.z);
          if (h > best.h) best = { k: (j * W + i) * 4, h };
        }
      expect(best.h).toBeGreaterThan(0);
      expect(image[best.k] ?? 0).toBeGreaterThanOrEqual(image[best.k + 2] ?? 0);
    }
  });

  test("the image is fully opaque", () => {
    for (let k = 3; k < image.length; k += 4) expect(image[k]).toBe(255);
  });
});
