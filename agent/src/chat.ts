import { secp256k1 } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { ripemd160 } from "@noble/hashes/legacy.js";
import { hexToBytes } from "@noble/hashes/utils.js";
import { bech32 } from "@scure/base";

const MAX_TEXT = 200;
const PER_GAME = 500;
const PAGE = 100;
const SAY_SKEW_MS = 120_000;
const READ_SKEW_MS = 30_000;
const ADDRESS = /^g1[02-9ac-hj-np-z]{38}$/;
const PUBLIC_KEY = /^0[23][0-9a-f]{64}$/;
const SIGNATURE = /^[0-9a-f]{128}$/;

export interface ChatMessage {
  readonly n: number;
  readonly account: string;
  readonly text: string;
  readonly at: number;
}

export function chatPayload(kind: "say" | "read", gameId: number, account: string, signedAt: number, text = ""): Uint8Array {
  const body = kind === "say" ? `nauarch-chat\n${gameId}\n${account}\n${signedAt}\n${text}` : `nauarch-chat-read\n${gameId}\n${account}\n${signedAt}`;
  return new TextEncoder().encode(body);
}

export function cleanText(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim();
  return text.length > 0 && text.length <= MAX_TEXT ? text : null;
}

export function ownerOfKey(publicKeyHex: string): string {
  return bech32.encode("g", bech32.toWords(ripemd160(sha256(hexToBytes(publicKeyHex)))));
}

export function verifyChat(src: Record<string, unknown>, payload: Uint8Array, now: number, kind: "say" | "read"): string | null {
  const { account, publicKey, signature } = src;
  const signedAt = Number(src.signedAt);
  if (typeof account !== "string" || !ADDRESS.test(account)) return null;
  if (typeof publicKey !== "string" || !PUBLIC_KEY.test(publicKey)) return null;
  if (typeof signature !== "string" || !SIGNATURE.test(signature) || !Number.isSafeInteger(signedAt)) return null;
  if (Math.abs(now - signedAt) > (kind === "say" ? SAY_SKEW_MS : READ_SKEW_MS)) return null;
  try {
    if (!secp256k1.verify(hexToBytes(signature), payload, hexToBytes(publicKey))) return null;
  } catch {
    return null;
  }
  return ownerOfKey(publicKey) === account ? account : null;
}

export class ChatBook {
  readonly #games = new Map<number, ChatMessage[]>();
  readonly #seen = new Set<string>();

  add(gameId: number, account: string, text: string, at: number): number | null {
    const key = `${gameId}:${account}:${at}`;
    const list = this.#games.get(gameId) ?? [];
    if (this.#seen.has(key) || list.length >= PER_GAME) return null;
    this.#seen.add(key);
    const n = list.length + 1;
    this.#games.set(gameId, [...list, { n, account, text, at }]);
    return n;
  }

  after(gameId: number, after: number): ChatMessage[] {
    return (this.#games.get(gameId) ?? []).filter((m) => m.n > after).slice(0, PAGE);
  }
}
