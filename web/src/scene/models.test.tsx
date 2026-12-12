import { renderHook } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

const scene = { name: "flagship" };
vi.mock("@react-three/drei", () => ({ useGLTF: Object.assign(() => ({ scene }), { preload: () => undefined }) }));

describe("useFlagshipProto", () => {
  test("keeps the same flagship between renders so the fleet is not rebuilt", async () => {
    const { useFlagshipProto } = await import("./models");
    const { result, rerender } = renderHook(() => useFlagshipProto(null, "brine"));
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});
