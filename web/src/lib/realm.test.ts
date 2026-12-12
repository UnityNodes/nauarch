import { describe, expect, it } from "vitest";
import { ANSWER_GAS, FIRE_GAS, isAddress, PLAYER_GAS, realmCall, realmView, REVEAL_GAS, type RealmReader } from "./realm";

const ME = "g10xcqpzrky6eff2g52qdye53xkk9jxkvrjuxlp8";
const ROOT = "ab".repeat(32);
const SALT = "cd".repeat(32);
const KEY = "ef".repeat(32);
const SIG = "12".repeat(64);

const player = {
  account_id: ME, nickname: "Anna", display_name: "Anna", gold: "120", wins: 3, losses: 1, battles: 4,
  xp: 150, rank: "Captain", class: "Brig", next_rank_xp: 300, tower: 7,
};
const config = {
  nauarch: "g1a0qwuze2h85zw7nqpsj3ga0z9geyrgwpyrm3m2", owner: "g1g975h6gdx5mryeac72h6lj2nzygugxhye65gfe", games: 12, players: 5,
  base_entry: "10", entry_threshold: "1000", bounty_bps: 500, bounty_cap: "50",
  lobby_timeout_blocks: 600, move_timeout_blocks: 300, reveal_timeout_blocks: 900, scored_shots: 40,
};
const game = (id: number) => ({ id, status: "Playing" });

function reader(answers: Record<string, unknown>): RealmReader & { readonly asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    async evaluate(expression: string): Promise<string> {
      asked.push(expression);
      if (!(expression in answers)) throw new Error(`unexpected ${expression}`);
      const v = answers[expression];
      return typeof v === "string" ? v : JSON.stringify(v);
    },
  };
}

describe("realm views", () => {
  it("reads a captain and his ship from one player record", async () => {
    const r = reader({ [`PlayerJSON(address("${ME}"))`]: player });

    const p = await realmView(r, "get_player", { account_id: ME });
    const s = await realmView(r, "get_ship", { token_id: ME });

    expect(p).toMatchObject({ account_id: ME, display_name: "Anna", gold: "120", games_vs_nauarch: 4, wins: 3, losses: 1, flagship: ME });
    expect(s).toMatchObject({ token_id: ME, owner_id: ME, captain: "Anna", class: "Brig", rank: "Captain", xp: 150, next_rank_xp: 300, sunk: 7, frozen: false });
  });

  it("returns no captain for an address the realm has never seen", async () => {
    const r = reader({ [`PlayerJSON(address("${ME}"))`]: null });

    expect(await realmView(r, "get_player", { account_id: ME })).toBeNull();
    expect(await realmView(r, "get_ship", { token_id: ME })).toBeNull();
  });

  it("treats battle id 0 as no open battle", async () => {
    const expr = `ActiveBattleOf(address("${ME}"))`;

    expect(await realmView(reader({ [expr]: "0" }), "active_game_of", { account_id: ME })).toBeNull();
    expect(await realmView(reader({ [expr]: "4" }), "active_game_of", { account_id: ME })).toBe(4);
  });

  it("reads a battle with its history and skips missing battles in a page", async () => {
    const r = reader({ "GameJSON(4)": game(4), "HistoryJSON(4)": [{ n: 0 }], "GameJSON(5)": null, "GameJSON(6)": game(6), "HistoryJSON(5)": [] });

    expect(await realmView(r, "get_game", { game_id: 4 })).toEqual(game(4));
    expect(await realmView(r, "get_history", { game_id: 4 })).toEqual([{ n: 0 }]);
    expect(await realmView(r, "get_battle", { game_id: 4 })).toEqual({ game: game(4), history: [{ n: 0 }] });
    expect(await realmView(r, "get_battle", { game_id: 5 })).toBeNull();
    expect(await realmView(r, "games_since", { from_id: 4, limit: 3 })).toEqual([game(4), game(6)]);
  });

  it("maps the realm config onto the game settings", async () => {
    const r = reader({ "ConfigJSON()": config });

    const c = await realmView(r, "config", {});

    expect(c).toMatchObject({ owner: config.owner, nauarch: config.nauarch, games: 12, players: 5 });
    expect((c as { settings: object }).settings).toMatchObject({ base_entry: "10", bounty_bps: 500, move_timeout_blocks: 300, scored_shots: 40 });
    expect(await realmView(r, "duel_timeout", {})).toBe(600);
  });

  it("reads the admiralty heat map and the treasury", async () => {
    const heat = Array.from({ length: 100 }, (_, i) => (i === 7 ? 9 : i === 3 ? 5 : i === 50 ? 5 : 0));
    const r = reader({ "AdmiraltyJSON()": { heat, boards_counted: 2, day: 1 }, "TreasuryJSON()": { balance: "1" } });

    expect(await realmView(r, "admiralty", {})).toMatchObject({ boards_counted: 2 });
    expect(await realmView(r, "treasury", {})).toEqual({ balance: "1" });
  });

  it("reads relics and the catalog from the realm", async () => {
    const r = reader({ [`RelicsJSON(address("${ME}"))`]: { account: ME, relics: [] }, "CatalogJSON()": { skins: [] } });

    expect(await realmView(r, "relics", { account_id: ME })).toEqual({ account: ME, relics: [] });
    expect(await realmView(r, "catalog", {})).toEqual({ skins: [] });
    const sr = reader({ "SeasonJSON(-1)": { season: 9 }, "SeasonJSON(8)": { season: 8 }, [`BountiesJSON(address("${ME}"))`]: { day: 62 } });
    expect(await realmView(sr, "season", {})).toEqual({ season: 9 });
    expect(await realmView(sr, "season", { season: 8 })).toEqual({ season: 8 });
    expect(await realmView(sr, "bounties", { account_id: ME })).toEqual({ day: 62 });
    const art = reader({ [`Render("relic/flagship/${ME}")`]: `# Flagship\n\n![Flagship](data:image/svg+xml;base64,${btoa("<svg/>")})` });
    expect(await realmView(art, "relic_art", { token: `flagship/${ME}` })).toBe("<svg/>");
    await expect(realmView(art, "relic_art", { token: "flagship/../x" })).rejects.toThrow(/not a relic/);
  });

  it("has no ship art on chain, never asks the realm for it, and knows no model views", async () => {
    const r = reader({});

    expect(await realmView(r, "ship_svg", { token_id: ME })).toBeNull();
    await expect(realmView(r, "model", {})).rejects.toThrow("no view called model");
    expect(r.asked).toEqual([]);
  });

  it("refuses bad input before it reaches the realm", async () => {
    const r = reader({});

    await expect(realmView(r, "get_player", { account_id: "captain-one" })).rejects.toThrow(/not a gno address/);
    await expect(realmView(r, "get_player", { account_id: `${ME}"))+Evil(("` })).rejects.toThrow(/not a gno address/);
    await expect(realmView(r, "get_game", { game_id: 0 })).rejects.toThrow(/not a valid number/);
    await expect(realmView(r, "get_game", { game_id: "4" })).rejects.toThrow(/not a valid number/);
    await expect(realmView(r, "games_since", { from_id: 1, limit: 51 })).rejects.toThrow(/not a valid number/);
    await expect(realmView(r, "get_everything", {})).rejects.toThrow(/no view called get_everything/);
    expect(r.asked).toEqual([]);
  });

  it("recognises gno addresses", () => {
    expect(isAddress(ME)).toBe(true);
    expect(isAddress(ME.toUpperCase())).toBe(false);
    expect(isAddress(`${ME}x`)).toBe(false);
    expect(isAddress(null)).toBe(false);
  });
});

describe("realm moves", () => {
  it("sends the sealed board root when opening a battle", () => {
    expect(realmCall("challenge", { root: ROOT, tier: 0 })).toEqual({ fn: "ChallengeNauarch", args: [ROOT, "0"], gas: PLAYER_GAS });
    expect(realmCall("challenge", { root: `0x${ROOT.toUpperCase()}`, tier: 3 }).args).toEqual([ROOT, "3"]);
    expect(() => realmCall("challenge", { root: ROOT, tier: 4 })).toThrow(/tier/);
    expect(realmCall("open_duel", { root: ROOT, invite_key: KEY })).toEqual({ fn: "OpenBattle", args: [ROOT, KEY], gas: PLAYER_GAS });
    expect(realmCall("join_duel", { game_id: 9, root: ROOT, signature: SIG })).toEqual({ fn: "JoinBattle", args: ["9", ROOT, SIG], gas: PLAYER_GAS });
  });

  it("fires and answers with the proof joined into one argument", () => {
    const proof = [ROOT, SALT];

    expect(realmCall("fire", { game_id: 4, index: 17 })).toEqual({ fn: "Fire", args: ["4", "17"], gas: FIRE_GAS });
    expect(realmCall("answer", { game_id: 4, index: 17, cell: 1, salt: SALT, proof })).toEqual({ fn: "Answer", args: ["4", "17", "true", SALT, ROOT + SALT, "-1"], gas: ANSWER_GAS });
    expect(realmCall("answer", { game_id: 4, index: 17, cell: 0, salt: SALT, proof, then_fire: 23 }).args).toEqual(["4", "17", "false", SALT, ROOT + SALT, "23"]);
  });

  it("gives the reveal more gas than an ordinary move", () => {
    const salts = Array.from({ length: 100 }, () => SALT);

    const r = realmCall("reveal", { game_id: 4, cells: "01".repeat(50), salts });

    expect(r).toEqual({ fn: "Reveal", args: ["4", "01".repeat(50), salts.join("")], gas: REVEAL_GAS });
    expect(REVEAL_GAS).toBeGreaterThan(PLAYER_GAS);
  });

  it("names, resigns and claims a late move", () => {
    expect(realmCall("set_nickname", { nickname: "Anna Bonny" })).toEqual({ fn: "SetNickname", args: ["Anna Bonny"], gas: PLAYER_GAS });
    expect(realmCall("resign", { game_id: 4 })).toEqual({ fn: "Resign", args: ["4"], gas: PLAYER_GAS });
    expect(realmCall("claim_timeout", { game_id: 4 })).toEqual({ fn: "ClaimTimeout", args: ["4"], gas: PLAYER_GAS });
  });

  it("claims, buys, equips and gives relics, paying only for a priced skin", () => {
    expect(realmCall("claim_skin", { name: "coral", price: 0 })).toEqual({ fn: "ClaimSkin", args: ["coral"], gas: PLAYER_GAS });
    expect(realmCall("claim_skin", { name: "kraken", price: 1_000_000 })).toEqual({ fn: "ClaimSkin", args: ["kraken"], gas: PLAYER_GAS, send: 1_000_000 });
    expect(realmCall("claim_season", { season: 3 })).toEqual({ fn: "ClaimSeasonSkin", args: ["3"], gas: PLAYER_GAS });
    expect(() => realmCall("claim_season", { season: -1 })).toThrow(/season/);
    expect(realmCall("claim_flagship", {})).toEqual({ fn: "ClaimFlagship", args: [], gas: PLAYER_GAS });
    expect(realmCall("claim_medal", { kind: "sniper" })).toEqual({ fn: "ClaimMedal", args: ["sniper"], gas: PLAYER_GAS });
    expect(realmCall("find_cove", {})).toEqual({ fn: "FindCove", args: [], gas: PLAYER_GAS });
    expect(realmCall("equip_skin", { token: "skin/kraken/1" })).toEqual({ fn: "EquipSkin", args: ["skin/kraken/1"], gas: PLAYER_GAS });
    expect(realmCall("equip_skin", { token: "" })).toEqual({ fn: "EquipSkin", args: [""], gas: PLAYER_GAS });
    expect(realmCall("give_relic", { to: ME, token: "skin/coral/3" })).toEqual({ fn: "GiveRelic", args: [ME, "skin/coral/3"], gas: PLAYER_GAS });
    expect(() => realmCall("equip_skin", { token: "medal/sniper/x" })).toThrow(/not a skin/);
    expect(() => realmCall("give_relic", { to: ME, token: "flagship/x" })).toThrow(/token is not valid/);
    expect(() => realmCall("claim_skin", { name: "Kraken!", price: 0 })).toThrow(/name is not valid/);
  });

  it("refuses malformed moves before signing anything", () => {
    expect(() => realmCall("challenge", { root: "ab", tier: 0 })).toThrow(/32-byte hex/);
    expect(() => realmCall("open_duel", { root: ROOT, invite_key: "ef" })).toThrow(/32 bytes of hex/);
    expect(() => realmCall("join_duel", { game_id: 9, root: ROOT, signature: KEY })).toThrow(/64 bytes of hex/);
    expect(() => realmCall("fire", { game_id: 4, index: 100 })).toThrow(/index/);
    expect(() => realmCall("fire", { game_id: 0, index: 1 })).toThrow(/game_id/);
    expect(() => realmCall("answer", { game_id: 4, index: 1, cell: 2, salt: SALT, proof: [] })).toThrow(/cell/);
    expect(() => realmCall("answer", { game_id: 4, index: 1, cell: 1, salt: SALT, proof: ["zz"] })).toThrow(/list of hashes/);
    expect(() => realmCall("answer", { game_id: 4, index: 1, cell: 0, salt: SALT, proof: [], then_fire: 100 })).toThrow(/then_fire/);
    expect(() => realmCall("reveal", { game_id: 4, cells: "2".repeat(100), salts: [] })).toThrow(/100 digits/);
    expect(() => realmCall("reveal", { game_id: 4, cells: "0".repeat(100), salts: [SALT] })).toThrow(/list of hashes/);
    expect(() => realmCall("set_nickname", { nickname: "1x" })).toThrow(/nickname must be/);
    expect(() => realmCall("sink_everything", {})).toThrow(/no move called sink_everything/);
  });
});
