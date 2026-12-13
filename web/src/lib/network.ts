export type Network = "testnet" | "mainnet";

export const NETWORK_KEY = "nauarch.network";
const PARAM = "net";

export function isNetwork(v: unknown): v is Network {
  return v === "testnet" || v === "mainnet";
}

export function resolveNetwork(search: string, stored: string | null, mainnetReady: boolean): Network {
  if (!mainnetReady) return "testnet";
  const asked = new URLSearchParams(search).get(PARAM);
  if (isNetwork(asked)) return asked;
  return isNetwork(stored) ? stored : "testnet";
}

export function storageKey(network: Network, key: string): string {
  return network === "mainnet" ? `mainnet:${key}` : key;
}

export type RealmState = "live" | "waiting" | "unknown";

const NOT_ENABLED = /InvalidPackageError|InvalidPkgPathError|package not found/;

export function realmStateOf(body: unknown): RealmState {
  const base = (body as { result?: { response?: { ResponseBase?: { Error?: unknown; Log?: unknown; Data?: unknown } } } } | null)?.result?.response?.ResponseBase;
  if (!base) return "unknown";
  if (base.Error) {
    const text = `${JSON.stringify(base.Error)} ${typeof base.Log === "string" ? base.Log : ""}`;
    return NOT_ENABLED.test(text) ? "waiting" : "unknown";
  }
  return base.Data ? "live" : "unknown";
}

function toBase64(text: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}

export async function probeRealm(rpcUrl: string, realm: string, fetchFn: typeof fetch = fetch): Promise<RealmState> {
  const url = (rpcUrl.split(",")[0] ?? rpcUrl).trim();
  try {
    const res = await fetchFn(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "abci_query", params: ["vm/qfile", toBase64(realm), "0", false] }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return "unknown";
    return realmStateOf(await res.json());
  } catch {
    return "unknown";
  }
}

let active: Network | null = null;

export function mainnetConfigured(): boolean {
  return Boolean((import.meta.env.VITE_MAINNET_REALM as string | undefined)?.trim());
}

export function activeNetwork(): Network {
  if (active) return active;
  if (typeof window === "undefined") return "testnet";
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(NETWORK_KEY);
  } catch {
    stored = null;
  }
  active = resolveNetwork(window.location.search, stored, mainnetConfigured());
  if (active !== stored && mainnetConfigured()) {
    try {
      window.localStorage.setItem(NETWORK_KEY, active);
    } catch {
      return active;
    }
  }
  return active;
}

export function chooseNetwork(network: Network): void {
  try {
    window.localStorage.setItem(NETWORK_KEY, network);
  } catch {
    return;
  }
  const url = new URL(window.location.href);
  url.searchParams.delete(PARAM);
  window.location.assign(url.toString());
}
