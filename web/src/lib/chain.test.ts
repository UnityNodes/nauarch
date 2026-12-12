import { describe, expect, it } from "vitest";
import { makeBlockPace } from "./chain";

const blockAt = (times: Record<number, string>): typeof fetch =>
  (async (_url: string, init?: RequestInit) => {
    const h = Number((JSON.parse(String(init?.body)) as { params: { height: string } }).params.height);
    return { json: async () => ({ result: { block: { header: { time: times[h] } } } }) };
  }) as unknown as typeof fetch;

describe("block pace", () => {
  it("measures how long the chain takes per block over the last hundred blocks", async () => {
    const pace = makeBlockPace("https://rpc.example", async () => 1100, blockAt({ 1000: "2026-12-01T10:00:00Z", 1100: "2026-12-01T10:06:00Z" }));
    expect(await pace()).toBe(3600);
  });

  it("refuses to guess when the chain gives no block time", async () => {
    const pace = makeBlockPace("https://rpc.example", async () => 1100, blockAt({}));
    await expect(pace()).rejects.toThrow();
  });
});
