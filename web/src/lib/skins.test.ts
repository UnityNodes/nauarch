import { describe, expect, it } from "vitest";
import { equippedSkin, equipSkin, ownedSkins, skinLook } from "./skins";
import { memoryStorage } from "./storage";

describe("skins", () => {
  it("has a look for known skins and a stable one for new names", () => {
    expect(skinLook("brine").title).toBe("Brine");
    expect(skinLook("sea-foam")).toEqual(skinLook("sea-foam"));
    expect(skinLook("sea-foam").title).toBe("sea foam");
  });

  it("only equips a skin the captain owns", () => {
    const store = memoryStorage();
    equipSkin(store, "a", "coral");
    expect(equippedSkin(store, "a", ["brine", "coral"])).toBe("coral");
    expect(equippedSkin(store, "a", ["brine"])).toBeNull();
    expect(equippedSkin(store, "b", ["coral"])).toBeNull();
    equipSkin(store, "a", null);
    expect(equippedSkin(store, "a", ["coral"])).toBeNull();
  });
});

describe("owned skins", () => {
  it("reads skins held as relics on chain and always keeps the default look", async () => {
    const viewer = {
      async view<T>(method: string): Promise<T> {
        if (method === "catalog") return { collection: "c", supply: 2, skins: [{ name: "brine" }, { name: "coral" }, { name: "kraken" }], medals: [] } as T;
        return { account: "a", relics: [{ id: "skin/kraken/1", kind: "skin", name: "kraken" }, { id: "medal/sniper/a", kind: "medal", name: "sniper" }], earned: [], equipped: "kraken", streak: 0 } as T;
      },
    };
    const r = await ownedSkins(viewer, "a");
    expect(r.all).toEqual(["brine", "coral", "kraken"]);
    expect(r.owned).toEqual(["brine", "kraken"]);
    expect(r.equipped).toBe("kraken");
  });
});
