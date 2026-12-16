import { describe, expect, it } from "vitest";
import { PubKeySecp256k1 } from "@gnolang/tm2-js-client";
import { createSessionMessage, forgetSession, newSessionKey, saveSession, sessionAllowPath, sessionError, SESSION_RENEW_MARGIN_S, SESSION_SPEND_LIMIT, SESSION_TTL_S, storedSession } from "./session";
import { memoryStorage } from "./storage";

const ME = "g10rkzydlrz9x37hct8ltd3r6fsd6d4am9t8g7hr";
const REALM = "gno.land/r/g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4/nauarch/v8";
const NOW = 1_800_000_000;

describe("playing session", () => {
  it("makes a fresh key that expires after a day and is bound to the realm", async () => {
    const { session, publicKey } = await newSessionKey(ME, REALM, NOW);
    expect(session.master).toBe(ME);
    expect(session.realm).toBe(REALM);
    expect(session.expiresAt).toBe(NOW + SESSION_TTL_S);
    expect(session.address).toMatch(/^g1[0-9a-z]{38}$/);
    expect(session.address).not.toBe(ME);
    expect(publicKey).toHaveLength(33);
  });

  it("asks Adena for a session that may only call this realm within a spend limit", async () => {
    const { session, publicKey } = await newSessionKey(ME, REALM, NOW);
    const msg = createSessionMessage(session, publicKey) as { type: string; value: Record<string, unknown> };
    expect(msg.type).toBe("/auth.m_create_session");
    expect(msg.value).toMatchObject({ creator: ME, expires_at: String(NOW + SESSION_TTL_S), allow_paths: [sessionAllowPath(REALM)], spend_limit: SESSION_SPEND_LIMIT, spend_period: String(SESSION_TTL_S) });
    const key = msg.value.session_key as { type_url: string; value: Uint8Array };
    expect(key.type_url).toBe("/tm.PubKeySecp256k1");
    expect(PubKeySecp256k1.decode(key.value).key).toEqual(publicKey);
  });

  it("keeps a session only for the same captain and realm, and renews it before it runs out", async () => {
    const store = memoryStorage();
    const { session } = await newSessionKey(ME, REALM, NOW);
    saveSession(store, session);
    expect(storedSession(store, ME, REALM, NOW + 60)).toEqual(session);
    expect(storedSession(store, "g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4", REALM, NOW)).toBeNull();
    expect(storedSession(store, ME, `${REALM}x`, NOW)).toBeNull();
    expect(storedSession(store, ME, REALM, session.expiresAt - SESSION_RENEW_MARGIN_S)).toBeNull();
    forgetSession(store);
    expect(storedSession(store, ME, REALM, NOW)).toBeNull();
  });

  it("drops a damaged record", () => {
    const store = memoryStorage();
    store.set("nauarch.gno.session.v1", "{not json");
    expect(storedSession(store, ME, REALM, NOW)).toBeNull();
    expect(store.get("nauarch.gno.session.v1")).toBeNull();
  });

  it("explains a session the chain no longer honours", () => {
    expect(sessionError("session expired: expires_at=1, block_time=2")).toMatch(/session has ended/);
    expect(sessionError("session not found error")).toMatch(/session has ended/);
    expect(sessionError("unauthorized error: unknown session")).toMatch(/session has ended/);
    expect(sessionError("session limit error")).toMatch(/daily limit/);
    expect(sessionError("session spend limit exceeded")).toMatch(/daily limit/);
    expect(sessionError("the realm refused that move")).toBe("the realm refused that move");
  });
});
