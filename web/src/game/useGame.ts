import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { makeBalance, makeCaller, makeBlockPace, makeHeight, makeViewer } from "@/lib/chain";
import type { AppConfig } from "@/lib/config";
import { AdenaError, approveSession, connectAdena, guestAllowed, makeAdenaCaller, savedWallet, waitForAdena, type AdenaApi } from "@/lib/adena";
import { createSessionMessage, forgetSession, makeSessionCaller, newSessionKey, saveSession, storedSession } from "@/lib/session";
import type { Caller } from "@/lib/chain";
import { ensureGuest, GuestError, hasGuestKey, refuelGuest } from "@/lib/guest";
import { fetchEvidence, fetchQuickAnswer, shareAnswer } from "@/lib/proofs";
import { browserStorage, type KeyValue } from "@/lib/storage";
import { GameSession, type Snapshot } from "./session";
import { rememberActive } from "./resume";

const BATTLE_POLL_MS = 1500;
const WATCH_POLL_MS = 700;
const HARBOUR_POLL_MS = 8000;
const OFFLINE_POLL_MS = 5000;
const HIDDEN_POLL_MS = 4000;

type Boot =
  | { readonly kind: "idle" }
  | { readonly kind: "boarding" }
  | { readonly kind: "error"; readonly message: string; readonly retryable: boolean }
  | { readonly kind: "ready"; readonly session: GameSession };

const boarded = new WeakMap<AppConfig, GameSession>();
const boarding = new WeakMap<AppConfig, Promise<GameSession>>();

interface Signer {
  readonly accountId: string;
  readonly caller: Caller;
  readonly refuel?: () => Promise<boolean>;
}

async function sessionCaller(api: AdenaApi, cfg: AppConfig, store: ReturnType<typeof browserStorage>, accountId: string): Promise<Caller> {
  const nowS = Math.floor(Date.now() / 1000);
  const kept = storedSession(store, accountId, cfg.realm, nowS);
  const ended = (): void => forgetSession(store);
  if (kept) return makeSessionCaller(cfg.rpcUrl, cfg.realm, kept, ended);
  const { session, publicKey } = await newSessionKey(accountId, cfg.realm, nowS);
  try {
    await approveSession(api, createSessionMessage(session, publicKey));
  } catch (err) {
    if (err instanceof AdenaError) return makeAdenaCaller(api, cfg.realm, accountId);
    throw err;
  }
  saveSession(store, session);
  return makeSessionCaller(cfg.rpcUrl, cfg.realm, session, ended);
}

async function signer(cfg: AppConfig, store: ReturnType<typeof browserStorage>): Promise<Signer> {
  if (savedWallet(store) === "adena") {
    const api = await waitForAdena();
    if (!api) throw new AdenaError(guestAllowed() ? "Adena is not installed in this browser. Install it, or switch back to playing as a guest." : "Mainnet is played with your own Adena wallet, and it is not installed in this browser. Install Adena, or play free on testnet.");
    const accountId = await connectAdena(api, cfg.chainId, cfg.rpcUrl.split(",")[0]?.trim() ?? cfg.rpcUrl);
    return { accountId, caller: await sessionCaller(api, cfg, store, accountId) };
  }
  const g = await ensureGuest(store, cfg.apiUrl, makeBalance(cfg.rpcUrl));
  return { accountId: g.accountId, caller: makeCaller(cfg.rpcUrl, cfg.realm, g.accountId, g.secretKey), refuel: () => refuelGuest(cfg.apiUrl, g.accountId) };
}

export function approvesEachMove(realm: string, accountId: string | null): boolean {
  const store = browserStorage();
  if (savedWallet(store) !== "adena") return false;
  return accountId === null || storedSession(store, accountId, realm, Math.floor(Date.now() / 1000)) === null;
}

function board(cfg: AppConfig): Promise<GameSession> {
  const known = boarding.get(cfg);
  if (known) return known;
  const store = browserStorage();
  const viewer = makeViewer(cfg.rpcUrl, cfg.realm);
  const made = signer(cfg, store).then((g) => {
    const session = new GameSession({
      accountId: g.accountId,
      viewer,
      caller: g.caller,
      store,
      evidence: (id) => fetchEvidence(cfg.apiUrl, id),
      quickAnswer: (id, index, root) => fetchQuickAnswer(cfg.apiUrl, id, index, root),
      shareAnswer: (id, answer) => shareAnswer(cfg.apiUrl, id, answer),
      refuel: g.refuel,
      height: makeHeight(cfg.rpcUrl),
      blockMs: makeBlockPace(cfg.rpcUrl),
    });
    boarded.set(cfg, session);
    rememberActive(store, g.accountId);
    return session;
  });
  boarding.set(cfg, made);
  made.catch(() => boarding.delete(cfg));
  return made;
}

export function useBoot(cfg: AppConfig, enabled = true): { boot: Boot; retry: () => void } {
  const [boot, setBoot] = useState<Boot>(() => {
    const known = boarded.get(cfg);
    return known ? { kind: "ready", session: known } : enabled ? { kind: "boarding" } : { kind: "idle" };
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    const known = boarded.get(cfg);
    if (known) {
      setBoot({ kind: "ready", session: known });
      return;
    }
    if (!enabled) {
      setBoot({ kind: "idle" });
      return;
    }
    setBoot({ kind: "boarding" });
    board(cfg)
      .then((session) => {
        if (!alive) return;
        setBoot({ kind: "ready", session });
      })
      .catch((err: unknown) => {
        if (!alive) return;
        const retryable = err instanceof GuestError ? err.retryable : true;
        setBoot({ kind: "error", message: err instanceof Error ? err.message : "Could not reach the harbour.", retryable });
      });
    return () => {
      alive = false;
    };
  }, [cfg, attempt, enabled]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { boot, retry };
}

export function useSession(session: GameSession): Snapshot {
  const subscribe = useCallback((fn: () => void) => session.subscribe(fn), [session]);
  const snap = useSyncExternalStore(subscribe, () => session.snapshot);
  const inBattle = snap.gameId !== null && snap.step?.kind !== "done";
  const theirMove = snap.step?.kind === "thinking" || snap.step?.kind === "wait" || snap.step?.kind === "answer";
  const delay = snap.offline ? OFFLINE_POLL_MS : inBattle ? (theirMove ? WATCH_POLL_MS : BATTLE_POLL_MS) : HARBOUR_POLL_MS;
  const delayRef = useRef(delay);
  useEffect(() => {
    delayRef.current = delay;
  }, [delay]);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    const loop = async (): Promise<void> => {
      if (!alive || running) return;
      running = true;
      await session.poll();
      running = false;
      const wait = delayRef.current;
      if (alive) timer = setTimeout(() => void loop(), document.hidden ? Math.max(wait, HIDDEN_POLL_MS) : wait);
    };
    const wake = (): void => {
      if (document.hidden || !alive || running) return;
      clearTimeout(timer);
      void loop();
    };
    void loop();
    document.addEventListener("visibilitychange", wake);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [session]);
  return snap;
}

export function useReducedMotion(): boolean {
  const query = useMemo(() => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null), []);
  const [reduced, setReduced] = useState(() => query?.matches ?? false);
  useEffect(() => {
    if (!query) return;
    const on = (e: MediaQueryListEvent): void => setReduced(e.matches);
    query.addEventListener("change", on);
    return () => query.removeEventListener("change", on);
  }, [query]);
  return reduced;
}

export function signedOnBefore(store: KeyValue): boolean {
  return savedWallet(store) === "adena" || hasGuestKey(store);
}
