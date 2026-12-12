import type { GameView, ShotView } from "@/lib/views";
import { storedAccount } from "@/lib/guest";
import { ACTIVE_ACCOUNT_SLOT, savedWallet } from "@/lib/adena";
import type { KeyValue } from "@/lib/storage";

interface SavedBattle {
  readonly game: GameView;
  readonly history: readonly ShotView[];
}


export function rememberActive(store: KeyValue, accountId: string): void {
  try {
    store.set(ACTIVE_ACCOUNT_SLOT, accountId);
  } catch {
    return;
  }
}

export function battleKey(accountId: string): string {
  return `nauarch.battle.${accountId}`;
}

export function saveBattle(store: KeyValue, accountId: string, game: GameView, history: readonly ShotView[]): void {
  try {
    store.set(battleKey(accountId), JSON.stringify({ game, history }));
  } catch {
    return;
  }
}

export function clearBattle(store: KeyValue, accountId: string): void {
  store.remove(battleKey(accountId));
}

function isBattle(v: unknown): v is SavedBattle {
  if (typeof v !== "object" || v === null) return false;
  const { game, history } = v as { game?: unknown; history?: unknown };
  if (typeof game !== "object" || game === null || !Array.isArray(history)) return false;
  const g = game as Partial<GameView>;
  return typeof g.id === "number" && Number.isInteger(g.id) && g.id >= 0 && typeof g.status === "string" && typeof g.a === "string";
}

export function loadBattle(store: KeyValue, accountId: string): SavedBattle | null {
  try {
    const v: unknown = JSON.parse(store.get(battleKey(accountId)) ?? "null");
    if (!isBattle(v) || v.game.status === "Finished") return null;
    if (v.game.a !== accountId && v.game.b !== accountId) return null;
    return v;
  } catch {
    return null;
  }
}

export function openBattle(store: KeyValue): number | null {
  const me = store.get(ACTIVE_ACCOUNT_SLOT) ?? (savedWallet(store) === "adena" ? null : storedAccount(store));
  return me === null ? null : (loadBattle(store, me)?.game.id ?? null);
}
