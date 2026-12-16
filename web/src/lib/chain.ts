import { GnoJSONRPCProvider, GnoWallet } from "@gnolang/gno-js-client";
import { TransactionEndpoint } from "@gnolang/tm2-js-client";
import type { ChainPrices } from "./fees";
import { realmCall, realmView } from "./realm";

const VIEW_TIMEOUT_MS = 8_000;
export const CALL_TIMEOUT_MS = 60_000;
const DEPOSIT_UGNOT = 0;

export function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} timed out`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export interface CallResult {
  readonly txHash: string | null;
  readonly ok: boolean;
  readonly value?: unknown;
  readonly error?: string;
}

export interface Viewer {
  view<T>(method: string, args?: object): Promise<T>;
}

export interface Caller {
  readonly accountId: string;
  call(method: string, args: object): Promise<CallResult>;
}

export interface Rpc {
  evaluate(expression: string): Promise<string>;
  height(): Promise<number>;
}

const providers = new Map<string, Promise<GnoJSONRPCProvider>>();

export function provider(rpcUrl: string): Promise<GnoJSONRPCProvider> {
  const url = rpcUrl.split(",")[0]?.trim() ?? rpcUrl;
  let p = providers.get(url);
  if (!p) {
    p = GnoJSONRPCProvider.create(url);
    p.catch(() => providers.delete(url));
    providers.set(url, p);
  }
  return p;
}

export function parseQeval(raw: string): string {
  const s = raw.trim();
  const str = /^\("((?:[^"\\]|\\.)*)" string\)$/s.exec(s);
  if (str) return JSON.parse(`"${str[1]}"`) as string;
  const other = /^\((\S+) [\w.*]+\)$/.exec(s);
  if (other) return other[1] as string;
  throw new Error(`unexpected realm output: ${s.slice(0, 80)}`);
}

export function makeRpc(rpcUrl: string, realm: string): Rpc {
  return {
    async evaluate(expression: string): Promise<string> {
      const p = await provider(rpcUrl);
      return parseQeval(await withTimeout(p.evaluateExpression(realm, expression), VIEW_TIMEOUT_MS, "realm read"));
    },
    async height(): Promise<number> {
      const p = await provider(rpcUrl);
      return withTimeout(p.getBlockNumber(), VIEW_TIMEOUT_MS, "block height");
    },
  };
}

export function makeHeight(rpcUrl: string): () => Promise<number> {
  return makeRpc(rpcUrl, "").height;
}

const PACE_SPAN = 100;
const PACE_TTL_MS = 5 * 60_000;

interface BlockReply {
  readonly result?: { readonly block?: { readonly header?: { readonly time?: string } } };
}

export function makeBlockPace(rpcUrl: string, height: () => Promise<number> = makeHeight(rpcUrl), fetchFn: typeof fetch = fetch, now: () => number = Date.now): () => Promise<number> {
  const url = (rpcUrl.split(",")[0] ?? rpcUrl).trim();
  let known: { readonly ms: number; readonly at: number } | null = null;
  const timeAt = async (h: number): Promise<number> => {
    const res = await fetchFn(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "block", params: { height: String(h) } }),
      signal: AbortSignal.timeout(VIEW_TIMEOUT_MS),
    });
    const t = Date.parse(((await res.json()) as BlockReply).result?.block?.header?.time ?? "");
    if (!Number.isFinite(t)) throw new Error("the chain did not report a block time");
    return t;
  };
  return async () => {
    if (known && now() - known.at < PACE_TTL_MS) return known.ms;
    const top = await height();
    const [from, to] = await Promise.all([timeAt(top - PACE_SPAN), timeAt(top)]);
    const ms = (to - from) / PACE_SPAN;
    if (!(ms > 0)) throw new Error("the chain reported blocks out of order");
    known = { ms, at: now() };
    return ms;
  };
}

export function makePrices(rpcUrl: string): () => Promise<ChainPrices> {
  return async () => {
    const p = await provider(rpcUrl);
    const [gas, storage] = await Promise.all([p.getGasPrice(), p.getStoragePrice()]);
    if (!gas || !(gas.gas > 0)) throw new Error("the chain did not report a gas price");
    return { gasUgnot: gas.amount, gasUnits: gas.gas, storageUgnotPerByte: Number(storage.amount) };
  };
}

export function makeBalance(rpcUrl: string): (address: string) => Promise<number> {
  return async (address) => {
    const p = await provider(rpcUrl);
    return withTimeout(p.getBalance(address, "ugnot"), VIEW_TIMEOUT_MS, "balance");
  };
}

export function makeViewer(rpcUrl: string, realm: string): Viewer {
  const rpc = makeRpc(rpcUrl, realm);
  return { view: <T>(method: string, args: object = {}) => realmView(rpc, method, args) as Promise<T> };
}

export function decodeData(b64: string | null | undefined): unknown {
  if (!b64) return undefined;
  try {
    const text = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    const first = /^\(([^)]*)\)/.exec(text.trim())?.[0] ?? "";
    const value = parseQeval(first);
    return /^-?\d+$/.test(value) ? Number(value) : value;
  } catch {
    return undefined;
  }
}

export function errorText(err: unknown): string {
  if (typeof err === "object" && err !== null) {
    const log = (err as { log?: unknown }).log;
    if (typeof log === "string" && log) return log;
  }
  return err instanceof Error ? err.message : String(err);
}

export interface Committed {
  readonly hash: string;
  readonly deliver_tx?: { readonly ResponseBase?: { readonly Data?: string | null; readonly Error?: unknown; readonly Log?: string } };
}

export function makeCaller(rpcUrl: string, realm: string, accountId: string, secretKey: string): Caller {
  const wallet = (async () => {
    const w = await GnoWallet.fromPrivateKey(Uint8Array.from(secretKey.match(/../g) ?? [], (h) => parseInt(h, 16)));
    w.connect(await provider(rpcUrl));
    return w;
  })();
  let fee: Promise<{ amount: number; gas: number }> | null = null;
  const price = (): Promise<{ amount: number; gas: number }> => {
    fee ??= wallet
      .then((w) => w.getGasPrice())
      .then((g) => {
        if (!g || !(g.gas > 0)) throw new Error("the chain did not report a gas price");
        return { amount: g.amount, gas: g.gas };
      })
      .catch((err: unknown) => {
        fee = null;
        throw err;
      });
    return fee;
  };
  let queue: Promise<unknown> = Promise.resolve();

  const send = async (method: string, args: object): Promise<CallResult> => {
    const { fn, args: list, gas, send: ugnot } = realmCall(method, args);
    const [w, p] = await Promise.all([wallet, price()]);
    const gasFee = `${Math.ceil((gas * p.amount) / p.gas)}ugnot`;
    const deposit = DEPOSIT_UGNOT > 0 ? new Map([["ugnot", DEPOSIT_UGNOT]]) : undefined;
    const funds = ugnot ? new Map([["ugnot", ugnot]]) : undefined;
    const out = (await withTimeout(
      w.callMethod(realm, fn, list, TransactionEndpoint.BROADCAST_TX_COMMIT, funds, deposit, { gas_wanted: BigInt(gas), gas_fee: gasFee }),
      CALL_TIMEOUT_MS,
      fn,
    )) as unknown as Committed;
    const base = out.deliver_tx?.ResponseBase;
    if (base?.Error) return { txHash: out.hash, ok: false, error: base.Log || "the realm refused that move" };
    return { txHash: out.hash, ok: true, value: decodeData(base?.Data) };
  };

  return {
    accountId,
    call(method: string, args: object): Promise<CallResult> {
      const run = async (): Promise<CallResult> => {
        try {
          return await send(method, args);
        } catch (err) {
          return { txHash: null, ok: false, error: errorText(err) };
        }
      };
      const next = queue.then(run, run);
      queue = next.catch(() => undefined);
      return next;
    },
  };
}
