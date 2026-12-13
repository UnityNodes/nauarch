import { GnoWallet } from "@gnolang/gno-js-client";
import { isAddress } from "./realm";
import type { KeyValue } from "./storage";

const SIGNER_SLOT = "nauarch.gno.signer.v1";
const ACCOUNT = "nauarch.gno.account.v1";
const SECRET = /^[0-9a-f]{64}$/;

export interface Guest {
  readonly accountId: string;
  readonly secretKey: string;
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
export type Balance = (address: string) => Promise<number>;

const hex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (s: string): Uint8Array => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));

export function loadOrCreateKey(store: KeyValue): { secretKey: string } {
  const saved = store.get(SIGNER_SLOT);
  if (saved && SECRET.test(saved)) return { secretKey: saved };
  if (saved) {
    store.remove(SIGNER_SLOT);
    store.remove(ACCOUNT);
  }
  const secretKey = hex(crypto.getRandomValues(new Uint8Array(32)));
  store.set(SIGNER_SLOT, secretKey);
  return { secretKey };
}

export async function addressOf(secretKey: string): Promise<string> {
  const wallet = await GnoWallet.fromPrivateKey(unhex(secretKey));
  return wallet.getAddress();
}

export function storedAccount(store: KeyValue): string | null {
  try {
    const v = JSON.parse(store.get(ACCOUNT) ?? "null") as { accountId?: unknown } | null;
    return isAddress(v?.accountId) ? v.accountId : null;
  } catch {
    return null;
  }
}

export class GuestError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

export const MIN_FUEL_UGNOT = 1_000_000;
const FUEL_TRIES = 10;
const FUEL_WAIT_MS = 1500;

async function topUp(apiUrl: string, address: string, fetchFn: Fetch): Promise<Response> {
  return fetchFn(`${apiUrl}/api/guest`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address }),
    signal: AbortSignal.timeout(90_000),
  });
}

async function waitForFuel(address: string, balance: Balance, wait: (ms: number) => Promise<void>): Promise<boolean> {
  for (let i = 0; i < FUEL_TRIES; i++) {
    const have = await balance(address).catch(() => 0);
    if (have >= MIN_FUEL_UGNOT) return true;
    await wait(FUEL_WAIT_MS);
  }
  return false;
}

export async function ensureGuest(
  store: KeyValue,
  apiUrl: string,
  balance: Balance,
  fetchFn: Fetch = fetch,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<Guest> {
  const { secretKey } = loadOrCreateKey(store);
  const accountId = await addressOf(secretKey);
  store.set(ACCOUNT, JSON.stringify({ accountId }));
  const have = await balance(accountId).catch(() => null);
  if (have !== null && have >= MIN_FUEL_UGNOT) return { accountId, secretKey };
  if (have !== null && have > 0) {
    void topUp(apiUrl, accountId, fetchFn).catch(() => undefined);
    return { accountId, secretKey };
  }
  let res: Response;
  try {
    res = await topUp(apiUrl, accountId, fetchFn);
  } catch {
    throw new GuestError("The harbour is unreachable. Check your connection and try again.", true);
  }
  const body = (await res.json().catch(() => ({}))) as { error?: unknown };
  if (!res.ok) {
    const message = typeof body.error === "string" && body.error.length < 200 ? body.error : res.status >= 500 ? "The harbour or the gno.land testnet is not answering right now. Try again in a minute." : "Could not sign you on as a captain.";
    throw new GuestError(message, res.status >= 500 || res.status === 429);
  }
  if (!(await waitForFuel(accountId, balance, wait))) throw new GuestError("Your ship is still waiting for fuel. Try again in a moment.", true);
  return { accountId, secretKey };
}

export function boardKey(accountId: string, gameId: number | "next"): string {
  return `nauarch.board.${accountId}.${gameId}`;
}

export async function refuelGuest(apiUrl: string, address: string, fetchFn: Fetch = fetch): Promise<boolean> {
  try {
    const res = await topUp(apiUrl, address, fetchFn);
    const body = (await res.json().catch(() => ({}))) as { refueled?: unknown };
    return res.ok && body.refueled === true;
  } catch {
    return false;
  }
}

export function hasGuestKey(store: KeyValue): boolean {
  try {
    return SECRET.test(store.get(SIGNER_SLOT) ?? "");
  } catch {
    return false;
  }
}
