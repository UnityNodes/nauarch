import { GnoWallet, MsgCall, decodeTxMessages, fundsToCoins } from "@gnolang/gno-js-client";
import { Any, PubKeySecp256k1, Secp256k1PubKeyType, TransactionEndpoint, type Tx } from "@gnolang/tm2-js-client";
import { CALL_TIMEOUT_MS, type CallResult, type Caller, type Committed, decodeData, errorText, provider as rpcProvider, withTimeout } from "./chain";
import { realmCall } from "./realm";
import type { KeyValue } from "./storage";

export const SESSION_TTL_S = 24 * 60 * 60;
export const SESSION_SPEND_LIMIT = "10000000ugnot";
export const SESSION_RENEW_MARGIN_S = 10 * 60;
const SESSION_SLOT = "nauarch.gno.session.v1";
const SECRET = /^[0-9a-f]{64}$/;

export interface SessionKey {
  readonly secretKey: string;
  readonly address: string;
  readonly master: string;
  readonly realm: string;
  readonly expiresAt: number;
}

const hex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (s: string): Uint8Array => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));

function isSessionKey(v: unknown): v is SessionKey {
  const s = v as Partial<SessionKey> | null;
  return Boolean(s) && typeof s?.secretKey === "string" && SECRET.test(s.secretKey) && typeof s.address === "string" && typeof s.master === "string" && typeof s.realm === "string" && typeof s.expiresAt === "number";
}

export function storedSession(store: KeyValue, master: string, realm: string, nowS: number): SessionKey | null {
  const raw = store.get(SESSION_SLOT);
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    store.remove(SESSION_SLOT);
    return null;
  }
  if (!isSessionKey(parsed)) {
    store.remove(SESSION_SLOT);
    return null;
  }
  if (parsed.master !== master || parsed.realm !== realm || parsed.expiresAt - SESSION_RENEW_MARGIN_S <= nowS) return null;
  return parsed;
}

export function saveSession(store: KeyValue, session: SessionKey): void {
  store.set(SESSION_SLOT, JSON.stringify(session));
}

export function forgetSession(store: KeyValue): void {
  store.remove(SESSION_SLOT);
}

export async function newSessionKey(master: string, realm: string, nowS: number): Promise<{ session: SessionKey; publicKey: Uint8Array }> {
  const secretKey = hex(crypto.getRandomValues(new Uint8Array(32)));
  const wallet = await GnoWallet.fromPrivateKey(unhex(secretKey));
  const [address, publicKey] = await Promise.all([wallet.getAddress(), wallet.getSigner().getPublicKey()]);
  return { session: { secretKey, address, master, realm, expiresAt: nowS + SESSION_TTL_S }, publicKey };
}

export function sessionAllowPath(realm: string): string {
  return `vm/exec:${realm}`;
}

export function createSessionMessage(session: SessionKey, publicKey: Uint8Array): { type: string; value: object } {
  return {
    type: "/auth.m_create_session",
    value: {
      creator: session.master,
      session_key: Any.create({ type_url: Secp256k1PubKeyType, value: PubKeySecp256k1.encode({ key: publicKey }).finish() }),
      expires_at: String(session.expiresAt),
      allow_paths: [sessionAllowPath(session.realm)],
      spend_limit: SESSION_SPEND_LIMIT,
      spend_period: String(SESSION_TTL_S),
    },
  };
}

export const SESSION_CREATE_GAS = 3_000_000;

export function sessionError(text: string): string {
  if (/session.*(not found|expired)|unknown session|SessionNotFound|SessionExpired/i.test(text)) return "Your Adena session has ended. Reload the page and approve a new one in Adena.";
  if (/session.*limit|SessionLimit/i.test(text)) return "Your Adena session has spent its daily limit. Reload the page and approve a new session in Adena.";
  if (/session.*not allowed|SessionNotAllowed/i.test(text)) return "Your Adena session does not cover this move. Reload the page and approve a new session in Adena.";
  return text;
}

export function makeSessionCaller(rpcUrl: string, realm: string, session: SessionKey, onEnded: () => void = () => undefined): Caller {
  const ready = (async () => {
    const provider = await rpcProvider(rpcUrl);
    const wallet = await GnoWallet.fromPrivateKey(unhex(session.secretKey));
    wallet.connect(provider);
    return { provider, wallet };
  })();
  let queue: Promise<unknown> = Promise.resolve();

  const explain = (raw: string): string => {
    const text = sessionError(raw);
    if (text !== raw) onEnded();
    return text;
  };
  const send = async (method: string, args: object): Promise<CallResult> => {
    const { fn, args: list, gas, send: ugnot } = realmCall(method, args);
    const { provider, wallet } = await ready;
    const [price, info] = await Promise.all([wallet.getGasPrice(), provider.getSession(session.master, session.address)]);
    if (!price || !(price.gas > 0)) throw new Error("the chain did not report a gas price");
    const msg = {
      caller: session.master,
      send: fundsToCoins(ugnot ? new Map([["ugnot", ugnot]]) : undefined),
      max_deposit: fundsToCoins(undefined),
      pkg_path: realm,
      func: fn,
      args: list,
    };
    const tx: Tx = {
      messages: [{ type_url: "/vm.m_call", value: MsgCall.encode(msg).finish() }],
      fee: { gas_wanted: BigInt(gas), gas_fee: `${Math.ceil((gas * price.amount) / price.gas)}ugnot` },
      memo: "",
      signatures: [],
    } as unknown as Tx;
    const signed = await wallet.signTransaction(tx, decodeTxMessages, { accountNumber: info.account_number ?? "0", sequence: info.sequence ?? "0" });
    const withSession = { ...signed, signatures: signed.signatures.map((s) => ({ ...s, session_addr: session.address })) } as Tx;
    const out = (await withTimeout(wallet.sendTransaction(withSession, TransactionEndpoint.BROADCAST_TX_COMMIT), CALL_TIMEOUT_MS, fn)) as unknown as Committed;
    const base = out.deliver_tx?.ResponseBase;
    if (base?.Error) return { txHash: out.hash, ok: false, error: explain(base.Log || "the realm refused that move") };
    return { txHash: out.hash, ok: true, value: decodeData(base?.Data) };
  };

  return {
    accountId: session.master,
    call(method: string, args: object): Promise<CallResult> {
      const run = async (): Promise<CallResult> => {
        try {
          return await send(method, args);
        } catch (err) {
          return { txHash: null, ok: false, error: explain(errorText(err)) };
        }
      };
      const next = queue.then(run, run);
      queue = next.catch(() => undefined);
      return next;
    },
  };
}
