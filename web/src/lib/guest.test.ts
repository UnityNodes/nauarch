import { describe, expect, it, vi } from "vitest";
import { addressOf, ensureGuest, GuestError, loadOrCreateKey, MIN_FUEL_UGNOT, refuelGuest, storedAccount } from "./guest";
import { memoryStorage } from "./storage";
import { accountLink, checkUrl, networkOf, readConfig, realmLink, txLink } from "./config";
import { parseQeval } from "./chain";

const KEY = "01".repeat(32);
const ADDRESS = "g10xcqpzrky6eff2g52qdye53xkk9jxkvrjuxlp8";
const REALM = "gno.land/r/demo/nauarch";
const SIGNER = "nauarch.gno.signer.v1";
const ACCOUNT = "nauarch.gno.account.v1";
const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const noWait = async (): Promise<void> => undefined;
const fuelled = async (): Promise<number> => MIN_FUEL_UGNOT;
const balances = (...values: number[]) => {
  const left = [...values];
  return vi.fn(async () => (left.length > 1 ? (left.shift() as number) : (left[0] as number)));
};

describe("guest", () => {
  it("keeps one key per browser", () => {
    const store = memoryStorage();

    const a = loadOrCreateKey(store);

    expect(a.secretKey).toMatch(/^[0-9a-f]{64}$/);
    expect(loadOrCreateKey(store)).toEqual(a);
  });

  it("replaces a corrupted key and forgets the account it belonged to", () => {
    const store = memoryStorage({ [SIGNER]: "garbage", [ACCOUNT]: JSON.stringify({ accountId: ADDRESS }) });

    const k = loadOrCreateKey(store);

    expect(k.secretKey).toMatch(/^[0-9a-f]{64}$/);
    expect(storedAccount(store)).toBeNull();
  });

  it("derives the gno address from the key", async () => {
    expect(await addressOf(KEY)).toBe(ADDRESS);
  });

  it("signs on without the harbour when the ship already has fuel", async () => {
    const store = memoryStorage({ [SIGNER]: KEY });
    const f = vi.fn(async () => json(200, {}));

    const g = await ensureGuest(store, "http://localhost:8787", fuelled, f, noWait);

    expect(g).toEqual({ accountId: ADDRESS, secretKey: KEY });
    expect(f).not.toHaveBeenCalled();
    expect(storedAccount(store)).toBe(ADDRESS);
  });

  it("lets a returning captain aboard at once and tops up the low tank in the background", async () => {
    const store = memoryStorage({ [SIGNER]: KEY });
    const f = vi.fn(async () => json(200, { refueled: true }));
    const wait = vi.fn(noWait);
    const balance = vi.fn(async () => MIN_FUEL_UGNOT / 4);

    const g = await ensureGuest(store, "http://localhost:8787", balance, f, wait);

    expect(g.accountId).toBe(ADDRESS);
    expect(balance).toHaveBeenCalledTimes(1);
    expect(f).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  });

  it("asks the harbour for fuel and waits until it lands", async () => {
    const store = memoryStorage({ [SIGNER]: KEY });
    const f = vi.fn(async () => json(200, { refueled: true }));
    const wait = vi.fn(noWait);

    const g = await ensureGuest(store, "http://localhost:8787", balances(0, 0, 0, MIN_FUEL_UGNOT), f, wait);

    expect(g.accountId).toBe(ADDRESS);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://localhost:8787/api/guest");
    expect(JSON.parse(String(init.body))).toEqual({ address: ADDRESS });
    expect(wait).toHaveBeenCalledTimes(2);
  });

  it("still signs on when a balance read fails once", async () => {
    let calls = 0;
    const flaky = async (): Promise<number> => (++calls === 1 ? Promise.reject(new Error("rate limited")) : MIN_FUEL_UGNOT);
    const f = vi.fn(async () => json(200, { refueled: true }));

    await expect(ensureGuest(memoryStorage({ [SIGNER]: KEY }), "", flaky, f, noWait)).resolves.toMatchObject({ accountId: ADDRESS });

    expect(calls).toBe(2);
  });

  it("gives up with a retryable error when the fuel never arrives", async () => {
    const f = vi.fn(async () => json(200, { refueled: true }));

    await expect(ensureGuest(memoryStorage(), "", balances(0), f, noWait)).rejects.toMatchObject({ retryable: true, message: /waiting for fuel/ });
  });

  it("passes the server message on limits and marks it retryable", async () => {
    const f = vi.fn(async () => json(429, { error: "too many new captains from this address, try again later" }));
    const down = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    const refused = vi.fn(async () => json(400, { error: "bad address" }));

    await expect(ensureGuest(memoryStorage(), "", balances(0), f, noWait)).rejects.toMatchObject({ retryable: true, message: /too many new captains/ });
    await expect(ensureGuest(memoryStorage(), "", balances(0), down, noWait)).rejects.toMatchObject({ retryable: true, message: /unreachable/ });
    await expect(ensureGuest(memoryStorage(), "", balances(0), refused, noWait)).rejects.toBeInstanceOf(GuestError);
    const gateway = vi.fn(async () => new Response("<html>502</html>", { status: 502 }));
    await expect(ensureGuest(memoryStorage(), "", balances(0), gateway, noWait)).rejects.toMatchObject({ retryable: true, message: /not answering right now/ });
    await expect(ensureGuest(memoryStorage(), "", balances(0), refused, noWait)).rejects.toMatchObject({ retryable: false });
  });

  it("trusts only a gno address as the stored account", () => {
    expect(storedAccount(memoryStorage({ [ACCOUNT]: JSON.stringify({ accountId: ADDRESS }) }))).toBe(ADDRESS);
    expect(storedAccount(memoryStorage({ [ACCOUNT]: JSON.stringify({ accountId: "captain-one" }) }))).toBeNull();
    expect(storedAccount(memoryStorage({ [ACCOUNT]: "{not json" }))).toBeNull();
    expect(storedAccount(memoryStorage())).toBeNull();
  });
});

describe("config", () => {
  const env = { VITE_GNO_RPC_URL: "https://rpc.example.org", VITE_GNO_CHAIN_ID: "test5", VITE_NAUARCH_REALM: REALM };

  it("accepts a comma list of RPC endpoints and checks each one", () => {
    const cfg = readConfig({ ...env, VITE_GNO_RPC_URL: "https://a.org/, https://b.org" });

    expect(cfg.rpcUrl).toBe("https://a.org,https://b.org");
    expect(() => readConfig({ ...env, VITE_GNO_RPC_URL: "https://a.org,http://evil.org" })).toThrow();
    expect(() => readConfig({ ...env, VITE_GNO_RPC_URL: "" })).toThrow(/not set/);
  });

  it("requires https except on localhost", () => {
    expect(checkUrl("X", "https://rpc.test5.gno.land/", false)).toBe("https://rpc.test5.gno.land");
    expect(checkUrl("X", "http://127.0.0.1:26657", false)).toBe("http://127.0.0.1:26657");
    expect(() => checkUrl("X", "http://evil.example", false)).toThrow(/https/);
    expect(() => checkUrl("X", "", false)).toThrow(/not set/);
    expect(checkUrl("X", undefined, true)).toBe("");
    expect(() => checkUrl("X", "https://user:pw@rpc.example.org", false)).toThrow(/credentials/);
  });

  it("validates the realm path and chain id", () => {
    expect(readConfig(env)).toMatchObject({ realm: REALM, chainId: "test5", explorerUrl: "", gnowebUrl: "" });
    expect(() => readConfig({ ...env, VITE_NAUARCH_REALM: "gno.land/p/demo/nauarch" })).toThrow(/realm path/);
    expect(() => readConfig({ ...env, VITE_NAUARCH_REALM: "Bad Realm" })).toThrow(/realm path/);
    expect(() => readConfig({ ...env, VITE_GNO_CHAIN_ID: "" })).toThrow(/CHAIN_ID/);
  });

  it("builds explorer and gnoweb links only for safe values", () => {
    const cfg = readConfig({ ...env, VITE_EXPLORER_URL: "https://gnoscan.io/", VITE_GNOWEB_URL: "https://test5.gno.land" });
    const hash = "Zm9vYmFyYmF6cXV4cXV1eGNvcmdlZ3JhdWx0Z2FycGx5";

    expect(txLink(cfg, hash)).toBe(`https://gnoscan.io/transactions/details?txhash=${encodeURIComponent(hash)}&chainId=test5`);
    expect(txLink(cfg, "javascript:alert(1)")).toBeNull();
    expect(txLink(cfg, null)).toBeNull();
    expect(txLink(readConfig(env), hash)).toBeNull();
    expect(accountLink(cfg, ADDRESS)).toBe(`https://gnoscan.io/account/${ADDRESS}?chainId=test5`);
    expect(accountLink(cfg, "not-an-address")).toBeNull();
    expect(accountLink(readConfig(env), ADDRESS)).toBeNull();
    expect(realmLink(cfg)).toBe("https://test5.gno.land/r/demo/nauarch");
    expect(realmLink(cfg, "battle/4")).toBe("https://test5.gno.land/r/demo/nauarch:battle/4");
    expect(realmLink(readConfig(env))).toBeNull();
  });

  it("names the network from the chain id", () => {
    expect(networkOf("gnoland-1")).toBe("Gno.land mainnet");
    expect(networkOf("dev")).toBe("local gnodev");
    expect(networkOf("test5")).toBe("Gno.land testnet test5");
  });
});

describe("realm output", () => {
  it("reads strings, numbers and other values out of a qeval result", () => {
    expect(parseQeval('("{\\"id\\":4}" string)')).toBe('{"id":4}');
    expect(parseQeval("(42 int)")).toBe("42");
    expect(parseQeval("(true bool)\n")).toBe("true");
    expect(parseQeval("(nil *nauarch.Battle)")).toBe("nil");
  });

  it("refuses output it does not understand", () => {
    expect(() => parseQeval("panic: no such battle")).toThrow(/unexpected realm output/);
  });
});

describe("fuel", () => {
  it("reports a refuel only when the harbour did one", async () => {
    const asked = vi.fn(async () => json(200, { refueled: true }));

    expect(await refuelGuest("", ADDRESS, asked)).toBe(true);
    expect(JSON.parse(String((asked.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ address: ADDRESS });
    expect(await refuelGuest("", ADDRESS, vi.fn(async () => json(200, { refueled: false })))).toBe(false);
    expect(await refuelGuest("", ADDRESS, vi.fn(async () => json(429, { refueled: true })))).toBe(false);
    expect(await refuelGuest("", ADDRESS, vi.fn(async () => { throw new Error("down"); }))).toBe(false);
  });
});
