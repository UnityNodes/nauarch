import { describe, expect, it } from "vitest";
import { connectAdena, findAdena, guestAllowed, makeAdenaCaller, saveWallet, savedWallet, type AdenaApi } from "./adena";
import { memoryStorage } from "./storage";

const ME = "g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4";
const REALM = "gno.land/r/x/nauarch/v6";

function fake(over: Partial<AdenaApi> & { chain?: string } = {}): AdenaApi & { readonly sent: object[]; readonly calls: string[] } {
  const sent: object[] = [];
  const calls: string[] = [];
  let chain = over.chain ?? "onyx-1";
  return {
    sent,
    calls,
    AddEstablish: async () => (calls.push("establish"), { status: "success", type: "ALREADY_CONNECTED" }),
    GetAccount: async () => (calls.push("account"), { status: "success", data: { address: ME, chainId: chain } }),
    SwitchNetwork: async (id) => (calls.push(`switch ${id}`), (chain = id), { status: "success", type: "SWITCH_NETWORK_SUCCESS" }),
    AddNetwork: async () => (calls.push("add"), { status: "success" }),
    DoContract: async (p) => (sent.push(p), { status: "success", data: { hash: "h1", deliver_tx: { ResponseBase: { Data: btoa('("skin/kraken/1" string)'), Error: null } } } }),
    ...over,
  };
}

describe("adena", () => {
  it("remembers the wallet choice and finds only a real Adena", () => {
    const store = memoryStorage();
    expect(savedWallet(store)).toBe("guest");
    saveWallet(store, "adena");
    expect(savedWallet(store)).toBe("adena");
    saveWallet(store, "guest");
    expect(savedWallet(store)).toBe("guest");
    expect(findAdena({ adena: { DoContract: 1 } })).toBeNull();
    expect(findAdena({ adena: fake() })).not.toBeNull();
  });

  it("signs only with Adena on mainnet, where a guest key would hold real GNOT", () => {
    const store = memoryStorage();
    expect(guestAllowed("testnet")).toBe(true);
    expect(guestAllowed("mainnet")).toBe(false);
    expect(savedWallet(store, "mainnet")).toBe("adena");
    saveWallet(store, "guest");
    expect(savedWallet(store, "mainnet")).toBe("adena");
    expect(savedWallet(store, "testnet")).toBe("guest");
  });

  it("connects and switches Adena to the game's chain", async () => {
    const api = fake({ chain: "test12" });
    expect(await connectAdena(api, "onyx-1", "https://rpc")).toBe(ME);
    expect(api.calls).toEqual(["establish", "account", "switch onyx-1", "account"]);
  });

  it("stops when the captain refuses the connection", async () => {
    const api = fake({ AddEstablish: async () => ({ status: "failure", type: "CONNECTION_REJECTED", message: "User rejected" }) });
    await expect(connectAdena(api, "onyx-1", "https://rpc")).rejects.toThrow("User rejected");
  });

  it("sends a realm call with the skin price attached and reads the return value", async () => {
    const api = fake();
    const r = await makeAdenaCaller(api, REALM, ME).call("claim_skin", { name: "kraken", price: 1_000_000 });
    expect(r).toEqual({ txHash: "h1", ok: true, value: "skin/kraken/1" });
    expect(api.sent[0]).toMatchObject({ messages: [{ type: "/vm.m_call", value: { caller: ME, send: "1000000ugnot", pkg_path: REALM, func: "ClaimSkin", args: ["kraken"] } }] });
  });

  it("reports a refused or failed transaction without throwing", async () => {
    const no = fake({ DoContract: async () => ({ status: "failure", message: "Transaction rejected by user" }) });
    expect(await makeAdenaCaller(no, REALM, ME).call("claim_flagship", {})).toEqual({ txHash: null, ok: false, error: "Transaction rejected by user" });
    const bad = fake({ DoContract: async () => ({ status: "success", data: { hash: "h2", deliver_tx: { ResponseBase: { Error: {}, Log: "nauarch: you already hold this skin" } } } }) });
    expect(await makeAdenaCaller(bad, REALM, ME).call("claim_skin", { name: "coral", price: 0 })).toMatchObject({ ok: false, error: "nauarch: you already hold this skin" });
  });
});
