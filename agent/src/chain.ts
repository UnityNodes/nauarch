import { GnoJSONRPCProvider, GnoWallet } from "@gnolang/gno-js-client";
import { TransactionEndpoint } from "@gnolang/tm2-js-client";

export interface Job {
  readonly id: number;
  readonly status: number;
  readonly shooter: number;
  readonly pending: number;
  readonly deadline: number;
  readonly winner: number;
  readonly reason: number;
  readonly scored: boolean;
  readonly revealed: boolean;
}

const RPC_TIMEOUT_MS = 10_000;
const GAS_PRICE_TTL_MS = 60_000;
const GAS_PRICE_MARGIN = 1.1;
const METHOD_GAS: Readonly<Record<string, number>> = { Fire: 12_000_000, Answer: 20_000_000, Speak: 10_000_000 };

export const WAITING = 0;
export const PLAYING = 1;
export const REVEALING = 2;
export const FINISHED = 3;
export const FLEET_SUNK = 1;

export interface ChainOptions {
  readonly rpc: string;
  readonly realm: string;
  readonly mnemonic: string;
  readonly gasWanted: number;
  readonly revealGasWanted: number;
  readonly maxDepositUgnot: number;
}

export function parseQeval(raw: string): string {
  const s = raw.trim();
  const str = /^\("((?:[^"\\]|\\.)*)" string\)$/s.exec(s);
  if (str) return JSON.parse(`"${str[1]}"`) as string;
  const other = /^\((\S+) [\w.]+\)$/.exec(s);
  if (other) return other[1] as string;
  throw new Error(`unexpected qeval output: ${s.slice(0, 80)}`);
}

export function parseJobs(text: string): Job[] {
  if (!text) return [];
  return text.split(";").map((line) => {
    const parts = line.trim().split(" ").map(Number);
    if (parts.length !== 9 || parts.some((n) => !Number.isFinite(n))) throw new Error(`bad job line: ${line}`);
    const [id, status, shooter, pending, deadline, winner, reason, scored, revealed] = parts as [number, number, number, number, number, number, number, number, number];
    return { id, status, shooter, pending, deadline, winner, reason, scored: scored === 1, revealed: revealed === 1 };
  });
}

export interface Seat {
  readonly address: string;
  eval(expression: string): Promise<string>;
  height(): Promise<number>;
  call(method: string, args: readonly string[]): Promise<string>;
}

export class Chain implements Seat {
  readonly #o: ChainOptions;
  readonly #provider: GnoJSONRPCProvider;
  readonly #wallet: GnoWallet;
  readonly address: string;
  #gasPrice: { readonly amount: number; readonly gas: number } | null = null;
  #gasPriceAt = 0;

  private constructor(o: ChainOptions, provider: GnoJSONRPCProvider, wallet: GnoWallet, address: string) {
    this.#o = o;
    this.#provider = provider;
    this.#wallet = wallet;
    this.address = address;
  }

  static async connect(o: ChainOptions): Promise<Chain> {
    const provider = await GnoJSONRPCProvider.create(o.rpc);
    const wallet = await GnoWallet.fromMnemonic(o.mnemonic);
    wallet.connect(provider);
    return new Chain(o, provider, wallet, await wallet.getAddress());
  }

  async eval(expression: string): Promise<string> {
    return parseQeval(await this.#provider.evaluateExpression(this.#o.realm, expression));
  }

  async height(): Promise<number> {
    const res = await fetch(`${this.#o.rpc.replace(/\/$/, "")}/status`, { signal: AbortSignal.timeout(RPC_TIMEOUT_MS) });
    const body = (await res.json()) as { result: { sync_info: { latest_block_height: string } } };
    return Number(body.result.sync_info.latest_block_height);
  }

  async #price(): Promise<{ amount: number; gas: number }> {
    if (this.#gasPrice && Date.now() - this.#gasPriceAt < GAS_PRICE_TTL_MS) return this.#gasPrice;
    try {
      const res = await fetch(`${this.#o.rpc.replace(/\/$/, "")}/abci_query?path="auth/gasprice"`, { signal: AbortSignal.timeout(RPC_TIMEOUT_MS) });
      const body = (await res.json()) as { result: { response: { ResponseBase: { Data: string } } } };
      const parsed = JSON.parse(Buffer.from(body.result.response.ResponseBase.Data, "base64").toString()) as { gas: string; price: string };
      const fresh = { amount: Number(parsed.price.replace(/ugnot$/, "")), gas: Number(parsed.gas) };
      if (!(fresh.gas > 0) || !(fresh.amount >= 0)) throw new Error("the chain reported an unreadable gas price");
      this.#gasPrice = fresh;
      this.#gasPriceAt = Date.now();
    } catch (err) {
      if (!this.#gasPrice) throw err;
    }
    return this.#gasPrice;
  }

  async #fee(gasWanted: number): Promise<string> {
    const price = await this.#price();
    const fee = Math.ceil((gasWanted * price.amount * GAS_PRICE_MARGIN) / price.gas);
    return `${fee}ugnot`;
  }

  async call(method: string, args: readonly string[]): Promise<string> {
    const gasWanted = method === "Reveal" ? this.#o.revealGasWanted : (METHOD_GAS[method] ?? this.#o.gasWanted);
    const result = await this.#wallet.callMethod(
      this.#o.realm,
      method,
      [...args],
      TransactionEndpoint.BROADCAST_TX_COMMIT,
      undefined,
      new Map([["ugnot", this.#o.maxDepositUgnot]]),
      { gas_wanted: BigInt(gasWanted), gas_fee: await this.#fee(gasWanted) },
    );
    return result.hash;
  }
}

const SEND_GAS = 2_000_000;

export class Purse {
  readonly #provider: GnoJSONRPCProvider;
  readonly #wallet: GnoWallet;
  readonly address: string;
  #queue: Promise<unknown> = Promise.resolve();

  private constructor(provider: GnoJSONRPCProvider, wallet: GnoWallet, address: string) {
    this.#provider = provider;
    this.#wallet = wallet;
    this.address = address;
  }

  static async connect(rpc: string, mnemonic: string): Promise<Purse> {
    const provider = await GnoJSONRPCProvider.create(rpc);
    const wallet = await GnoWallet.fromMnemonic(mnemonic);
    wallet.connect(provider);
    return new Purse(provider, wallet, await wallet.getAddress());
  }

  balance(address: string): Promise<number> {
    return this.#provider.getBalance(address, "ugnot");
  }

  send(address: string, ugnot: number): Promise<string> {
    const run = async (): Promise<string> => {
      const price = await this.#provider.getGasPrice();
      if (!price || !(price.gas > 0)) throw new Error("the chain did not report a gas price");
      const fee = `${Math.ceil((SEND_GAS * price.amount) / price.gas)}ugnot`;
      const out = await this.#wallet.transferFunds(address, new Map([["ugnot", ugnot]]), TransactionEndpoint.BROADCAST_TX_COMMIT, { gas_wanted: BigInt(SEND_GAS), gas_fee: fee });
      return out.hash;
    };
    const next = this.#queue.then(run, run);
    this.#queue = next.catch(() => undefined);
    return next;
  }
}
