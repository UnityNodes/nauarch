import type { CallResult, Caller } from "./chain";
import { networkOf } from "./config";
import { activeNetwork, type Network } from "./network";
import { SESSION_CREATE_GAS } from "./session";
import { isAddress, realmCall } from "./realm";
import type { KeyValue } from "./storage";

export const ACTIVE_ACCOUNT_SLOT = "nauarch.gno.active.v1";
export const ADENA_INSTALL_URL = "https://www.adena.app/";
const WALLET_SLOT = "nauarch.gno.wallet.v1";
const ESTABLISHED = new Set(["CONNECTION_SUCCESS", "ALREADY_CONNECTED"]);
const SWITCHED = new Set(["SWITCH_NETWORK_SUCCESS", "REDUNDANT_CHANGE_REQUEST"]);
const ADENA_WAIT_MS = 1500;

interface AdenaReply<D> {
  readonly code?: number;
  readonly status?: string;
  readonly type?: string;
  readonly message?: string;
  readonly data?: D;
}

interface Committed {
  readonly hash?: string;
  readonly deliver_tx?: { readonly ResponseBase?: { readonly Data?: string | null; readonly Error?: unknown; readonly Log?: string } };
}

export interface AdenaApi {
  AddEstablish(name: string, chainIds?: string | string[]): Promise<AdenaReply<unknown>>;
  GetAccount(): Promise<AdenaReply<{ readonly address?: string; readonly chainId?: string }>>;
  SwitchNetwork(chainId: string): Promise<AdenaReply<unknown>>;
  AddNetwork(network: { chainId: string; chainName: string; rpcUrl: string }): Promise<AdenaReply<unknown>>;
  DoContract(params: object): Promise<AdenaReply<Committed>>;
}

export type WalletKind = "guest" | "adena";

export function guestAllowed(network: Network = activeNetwork()): boolean {
  return network !== "mainnet";
}

export function savedWallet(store: KeyValue, network: Network = activeNetwork()): WalletKind {
  if (!guestAllowed(network)) return "adena";
  return store.get(WALLET_SLOT) === "adena" ? "adena" : "guest";
}

export function saveWallet(store: KeyValue, kind: WalletKind): void {
  try {
    if (kind === "adena") store.set(WALLET_SLOT, "adena");
    else store.remove(WALLET_SLOT);
    store.remove(ACTIVE_ACCOUNT_SLOT);
  } catch {
    return;
  }
}

export function findAdena(scope: { readonly adena?: unknown } = globalThis as { adena?: unknown }): AdenaApi | null {
  const a = scope.adena as Partial<AdenaApi> | undefined;
  return a && typeof a.DoContract === "function" && typeof a.GetAccount === "function" ? (a as AdenaApi) : null;
}

export async function waitForAdena(wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<AdenaApi | null> {
  const now = findAdena();
  if (now) return now;
  await wait(ADENA_WAIT_MS);
  return findAdena();
}

export class AdenaError extends Error {}

function refused(r: AdenaReply<unknown>, what: string): string {
  return r.message && r.message.length < 200 ? r.message : `Adena refused to ${what}.`;
}

export async function connectAdena(api: AdenaApi, chainId: string, rpcUrl: string): Promise<string> {
  const est = await api.AddEstablish("Nauarch", [chainId]);
  if (!ESTABLISHED.has(est.type ?? "")) throw new AdenaError(refused(est, "connect"));
  let acct = await api.GetAccount();
  if (acct.data?.chainId !== chainId) {
    let sw = await api.SwitchNetwork(chainId);
    if (sw.type === "UNADDED_NETWORK") {
      const add = await api.AddNetwork({ chainId, chainName: networkOf(chainId), rpcUrl });
      if (add.status !== "success") throw new AdenaError(refused(add, "add the network"));
      sw = await api.SwitchNetwork(chainId);
    }
    if (!SWITCHED.has(sw.type ?? "")) throw new AdenaError(refused(sw, `switch to ${chainId}`));
    acct = await api.GetAccount();
  }
  const address = acct.data?.address;
  if (!isAddress(address)) throw new AdenaError(refused(acct, "share your address"));
  return address;
}

function decodeData(b64: string | null | undefined): unknown {
  if (!b64) return undefined;
  try {
    const text = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    const str = /^\("((?:[^"\\]|\\.)*)" string\)/.exec(text.trim());
    return str ? (JSON.parse(`"${str[1]}"`) as string) : undefined;
  } catch {
    return undefined;
  }
}

export async function approveSession(api: AdenaApi, message: { readonly type: string; readonly value: object }): Promise<void> {
  const r = await api.DoContract({ messages: [message], gasFee: Math.ceil(SESSION_CREATE_GAS / 1000), gasWanted: SESSION_CREATE_GAS, memo: "" });
  if (r.status !== "success") throw new AdenaError(refused(r, "open a playing session"));
  const base = r.data?.deliver_tx?.ResponseBase;
  if (base?.Error) throw new AdenaError(base.Log || "the chain refused the playing session");
}

export function makeAdenaCaller(api: AdenaApi, realm: string, accountId: string): Caller {
  let queue: Promise<unknown> = Promise.resolve();
  const send = async (method: string, args: object): Promise<CallResult> => {
    const { fn, args: list, gas, send: ugnot } = realmCall(method, args);
    const value = { caller: accountId, send: ugnot ? `${ugnot}ugnot` : "", max_deposit: "", pkg_path: realm, func: fn, args: list };
    const r = await api.DoContract({ messages: [{ type: "/vm.m_call", value }], gasFee: Math.ceil(gas / 1000), gasWanted: gas, memo: "" });
    const base = r.data?.deliver_tx?.ResponseBase;
    const hash = r.data?.hash ?? null;
    if (r.status !== "success") return { txHash: hash, ok: false, error: base?.Log || refused(r, "send that move") };
    if (base?.Error) return { txHash: hash, ok: false, error: base.Log || "the realm refused that move" };
    return { txHash: hash, ok: true, value: decodeData(base?.Data) };
  };
  return {
    accountId,
    call(method: string, args: object): Promise<CallResult> {
      const run = async (): Promise<CallResult> => {
        try {
          return await send(method, args);
        } catch (err) {
          return { txHash: null, ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      };
      const next = queue.then(run, run);
      queue = next.catch(() => undefined);
      return next;
    },
  };
}
