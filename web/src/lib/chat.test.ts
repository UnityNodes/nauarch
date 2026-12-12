import { secp256k1 } from "@noble/curves/secp256k1.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it, vi } from "vitest";
import { chatClient, chatPayload } from "./chat";

const ME = "g10xcqpzrky6eff2g52qdye53xkk9jxkvrjuxlp8";

describe("duel chat client", () => {
  it("signs what it sends with the guest key and keeps only well-formed messages", async () => {
    const secret = secp256k1.utils.randomSecretKey();
    const publicKey = secp256k1.getPublicKey(secret, true);
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ n: 1, messages: [{ n: 1, account: "a", text: "hi", at: 1 }, { bogus: true }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const c = chatClient("", ME, bytesToHex(secret), fetchFn, () => 42);

    expect(await c.send(7, "Good luck!")).toBe(true);
    const body = JSON.parse(String(calls[0]?.init?.body)) as { signature: string; signedAt: number; publicKey: string };
    const read = await c.read(7, 0);

    expect(secp256k1.verify(hexToBytes(body.signature), chatPayload("say", 7, ME, 42, "Good luck!"), publicKey)).toBe(true);
    expect(body.publicKey).toBe(bytesToHex(publicKey));
    expect(body.publicKey).toMatch(/^0[23][0-9a-f]{64}$/);
    expect(read).toEqual([{ n: 1, account: "a", text: "hi", at: 1 }]);
    expect(calls[1]?.url).toMatch(new RegExp(`^/api/duel/7/chat\\?account=${ME}&publicKey=${bytesToHex(publicKey)}&`));
  });

  it("signs the read request so the harbour can tell it apart from a message", async () => {
    const secret = secp256k1.utils.randomSecretKey();
    const urls: string[] = [];
    const fetchFn = vi.fn(async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify({ messages: [] }), { status: 200 });
    }) as unknown as typeof fetch;
    const c = chatClient("", ME, bytesToHex(secret), fetchFn, () => 9);

    await c.read(3, 5);
    const q = new URL(urls[0] as string, "https://harbour.example").searchParams;

    expect(q.get("after")).toBe("5");
    expect(secp256k1.verify(hexToBytes(q.get("signature") as string), chatPayload("read", 3, ME, 9), secp256k1.getPublicKey(secret, true))).toBe(true);
    expect(secp256k1.verify(hexToBytes(q.get("signature") as string), chatPayload("say", 3, ME, 9), secp256k1.getPublicKey(secret, true))).toBe(false);
  });
});
