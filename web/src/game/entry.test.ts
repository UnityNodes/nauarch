import { describe, expect, it } from "vitest";
import { ACTIVE_ACCOUNT_SLOT, saveWallet } from "@/lib/adena";
import { hasGuestKey, loadOrCreateKey } from "@/lib/guest";
import { memoryStorage } from "@/lib/storage";
import { battleKey, openBattle, rememberActive } from "./resume";
import { signedOnBefore } from "./useGame";

const GUEST = "g1p9c6e9w7xz0wuy3vq96wrcamqys3eujskyjm9j";
const ADENA = "g1lsafesvm5f5tymm3xchldspvqs0q7yudkrcpgp";

describe("who has signed on before", () => {
  it("a fresh browser has not signed on", () => {
    expect(signedOnBefore(memoryStorage())).toBe(false);
  });

  it("a browser with a valid guest key or a saved Adena choice has", () => {
    const keyed = memoryStorage();
    loadOrCreateKey(keyed);
    expect(hasGuestKey(keyed)).toBe(true);
    expect(signedOnBefore(keyed)).toBe(true);
    const adena = memoryStorage();
    saveWallet(adena, "adena");
    expect(signedOnBefore(adena)).toBe(true);
  });

  it("a damaged key does not count, even with an account on record", () => {
    const store = memoryStorage();
    store.set("nauarch.gno.signer.v1", "not-a-key");
    store.set("nauarch.gno.account.v1", JSON.stringify({ accountId: GUEST }));
    expect(hasGuestKey(store)).toBe(false);
    expect(signedOnBefore(store)).toBe(false);
  });
});

describe("back to battle", () => {
  const withBattle = (account: string) => {
    const store = memoryStorage();
    store.set(battleKey(account), JSON.stringify({ game: { id: 7, status: "Playing", a: account, b: GUEST === account ? ADENA : GUEST }, history: [] }));
    return store;
  };

  it("follows the account that signed on last, Adena included", () => {
    const store = withBattle(ADENA);
    rememberActive(store, ADENA);
    expect(openBattle(store)).toBe(7);
  });

  it("does not offer the guest's battle once Adena is chosen", () => {
    const store = withBattle(GUEST);
    store.set("nauarch.gno.account.v1", JSON.stringify({ accountId: GUEST }));
    expect(openBattle(store)).toBe(7);
    saveWallet(store, "adena");
    expect(openBattle(store)).toBeNull();
  });

  it("forgets that account when the wallet changes", () => {
    const store = withBattle(ADENA);
    rememberActive(store, ADENA);
    saveWallet(store, "guest");
    expect(store.get(ACTIVE_ACCOUNT_SLOT)).toBeNull();
    expect(openBattle(store)).toBeNull();
    rememberActive(store, GUEST);
    expect(openBattle(store)).toBeNull();
  });
});
