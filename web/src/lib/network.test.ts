import { describe, expect, it } from "vitest";
import { readNetworks } from "./config";
import { probeRealm, realmStateOf, resolveNetwork, storageKey } from "./network";

const REALM = "gno.land/r/demo/nauarch/v8";
const base = { VITE_GNO_RPC_URL: "https://rpc.test.org", VITE_GNO_CHAIN_ID: "onyx-1", VITE_NAUARCH_REALM: REALM };
const mainnet = {
  VITE_MAINNET_REALM: REALM,
  VITE_MAINNET_CHAIN_ID: "gnoland-1",
  VITE_MAINNET_RPC_URL: "https://rpc.gno.land",
  VITE_MAINNET_API_URL: "https://site.org/mainnet",
  VITE_MAINNET_GNOWEB_URL: "https://gno.land",
};

const answer = (base: object) => ({ result: { response: { ResponseBase: base } } });

describe("network choice", () => {
  it("stays on testnet while no mainnet is configured", () => {
    expect(resolveNetwork("?net=mainnet", "mainnet", false)).toBe("testnet");
  });

  it("takes the link over the stored choice and ignores junk", () => {
    expect(resolveNetwork("?net=mainnet", "testnet", true)).toBe("mainnet");
    expect(resolveNetwork("?net=moon", "mainnet", true)).toBe("mainnet");
    expect(resolveNetwork("", "moon", true)).toBe("testnet");
    expect(resolveNetwork("", null, true)).toBe("testnet");
  });

  it("keeps mainnet keys apart from testnet keys", () => {
    expect(storageKey("testnet", "nauarch.guest")).toBe("nauarch.guest");
    expect(storageKey("mainnet", "nauarch.guest")).toBe("mainnet:nauarch.guest");
  });
});

describe("network config", () => {
  it("has no mainnet profile until its realm is set", () => {
    expect(readNetworks(base).mainnet).toBeNull();
    expect(readNetworks(base).testnet.network).toBe("testnet");
  });

  it("reads the mainnet profile from its own variables", () => {
    const n = readNetworks({ ...base, ...mainnet });
    expect(n.mainnet).toMatchObject({ network: "mainnet", chainId: "gnoland-1", rpcUrl: "https://rpc.gno.land", apiUrl: "https://site.org/mainnet", gnowebUrl: "https://gno.land" });
    expect(n.testnet.chainId).toBe("onyx-1");
  });

  it("refuses a half or unsafe mainnet profile", () => {
    expect(() => readNetworks({ ...base, ...mainnet, VITE_MAINNET_CHAIN_ID: "" })).toThrow(/VITE_MAINNET_CHAIN_ID/);
    expect(() => readNetworks({ ...base, ...mainnet, VITE_MAINNET_CHAIN_ID: "onyx-1" })).toThrow(/differ/);
    expect(() => readNetworks({ ...base, ...mainnet, VITE_MAINNET_RPC_URL: "http://evil.org" })).toThrow(/https/);
    expect(() => readNetworks({ ...base, ...mainnet, VITE_MAINNET_REALM: "gno.land/p/x" })).toThrow(/VITE_MAINNET_REALM/);
  });
});

describe("realm state", () => {
  it("reads a served package as live and a disabled one as waiting", () => {
    expect(realmStateOf(answer({ Error: null, Data: "YmF0dGxlLmdubw==" }))).toBe("live");
    expect(realmStateOf(answer({ Error: { "@type": "/vm.InvalidPackageError" }, Log: "--= Error =--", Data: null }))).toBe("waiting");
    expect(realmStateOf(answer({ Error: { "@type": "/vm.InvalidPkgPathError" }, Log: "package not found: x", Data: null }))).toBe("waiting");
  });

  it("does not call an outage a waiting package", () => {
    expect(realmStateOf(answer({ Error: { "@type": "/std.InternalError" }, Log: "boom" }))).toBe("unknown");
    expect(realmStateOf(null)).toBe("unknown");
    expect(realmStateOf({ error: "bad" })).toBe("unknown");
  });

  it("asks the first RPC for the realm files", async () => {
    const seen: string[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      seen.push(url, String(init.body));
      return new Response(JSON.stringify(answer({ Error: null, Data: "eA==" })));
    }) as unknown as typeof fetch;
    await expect(probeRealm("https://a.org,https://b.org", REALM, fetchFn)).resolves.toBe("live");
    expect(seen[0]).toBe("https://a.org");
    expect(seen[1]).toContain(btoa(REALM));
    expect(seen[1]).toContain("vm/qfile");
  });

  it("treats a failed request as unknown", async () => {
    const down = (async () => new Response("bad gateway", { status: 502 })) as unknown as typeof fetch;
    const thrown = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    await expect(probeRealm("https://a.org", REALM, down)).resolves.toBe("unknown");
    await expect(probeRealm("https://a.org", REALM, thrown)).resolves.toBe("unknown");
  });
});
