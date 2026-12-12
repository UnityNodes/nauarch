import { describe, expect, test } from "vitest";
import * as THREE from "three";
import { revealHidden } from "./warm";

describe("warming hidden objects", () => {
  test("hidden objects are shown for the compile and hidden again after", () => {
    const root = new THREE.Group();
    const rain = new THREE.Mesh();
    rain.visible = false;
    const inner = new THREE.Mesh();
    rain.add(inner);
    const sea = new THREE.Mesh();
    root.add(rain, sea);
    const restore = revealHidden(root);
    expect(rain.visible).toBe(true);
    expect(inner.visible).toBe(true);
    restore();
    expect(rain.visible).toBe(false);
    expect(sea.visible).toBe(true);
  });
});
