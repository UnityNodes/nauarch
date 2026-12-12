import { describe, expect, test } from "vitest";
import { memoryStorage } from "@/lib/storage";
import { foundCove, keepCove } from "./cove";

describe("the smugglers' cove log", () => {
  test("remembers the cove per captain", () => {
    const store = memoryStorage();
    expect(foundCove(store, "g1a")).toBeNull();
    keepCove(store, "g1a", "medal/smuggler/3");
    expect(foundCove(store, "g1a")).toEqual({ medal: "medal/smuggler/3" });
    expect(foundCove(store, "g1b")).toBeNull();
  });

  test("ignores a corrupted record", () => {
    const store = memoryStorage({ "nauarch.cove.v1:g1a": "{nope" });
    expect(foundCove(store, "g1a")).toBeNull();
  });
});
