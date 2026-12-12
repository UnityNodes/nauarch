import type { ConfigView, GameView, PlayerView, ShipStatsView, ShotView } from "./views";
import { NICK_HINT, validNickname } from "./nickname";

export interface RealmReader {
  evaluate(expression: string): Promise<string>;
}

export interface RealmCall {
  readonly fn: string;
  readonly args: string[];
  readonly gas: number;
  readonly send?: number;
}

export const PLAYER_GAS = 30_000_000;
export const FIRE_GAS = 12_000_000;
export const ANSWER_GAS = 20_000_000;
export const REVEAL_GAS = 120_000_000;

const ADDRESS = /^g1[02-9ac-hj-np-z]{38}$/;
const HASH = /^[0-9a-f]{64}$/;
const SKIN = /^[a-z][a-z-]{1,23}$/;
const MEDAL = /^[a-z][a-z-]{1,23}$/;
const SKIN_TOKEN = /^skin\/[a-z][a-z-]{1,23}\/\d{1,9}$/;
const RELIC_TOKEN = /^(skin\/[a-z][a-z-]{1,23}\/\d{1,9}|medal\/[a-z][a-z-]{1,23}\/g1[02-9ac-hj-np-z]{38}|flagship\/g1[02-9ac-hj-np-z]{38})$/;
const GAMES_PAGE_MAX = 50;

export function isAddress(v: unknown): v is string {
  return typeof v === "string" && ADDRESS.test(v);
}

function address(args: object, key: string): string {
  const v = (args as Record<string, unknown>)[key];
  if (!isAddress(v)) throw new Error(`${key} is not a gno address`);
  return v;
}

function int(args: object, key: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const v = (args as Record<string, unknown>)[key];
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw new Error(`${key} is not a valid number`);
  return v;
}

function hash(args: object, key: string): string {
  const v = (args as Record<string, unknown>)[key];
  if (typeof v !== "string" || !HASH.test(v.replace(/^0x/, "").toLowerCase())) throw new Error(`${key} is not a 32-byte hex value`);
  return v.replace(/^0x/, "").toLowerCase();
}

function pattern(args: object, key: string, re: RegExp): string {
  const v = (args as Record<string, unknown>)[key];
  if (typeof v !== "string" || !re.test(v)) throw new Error(`${key} is not valid`);
  return v;
}

function hex(args: object, key: string, bytes: number): string {
  const v = (args as Record<string, unknown>)[key];
  if (typeof v !== "string" || !new RegExp(`^[0-9a-f]{${bytes * 2}}$`).test(v)) throw new Error(`${key} is not ${bytes} bytes of hex`);
  return v;
}

function hashes(args: object, key: string, count?: number): string {
  const v = (args as Record<string, unknown>)[key];
  if (!Array.isArray(v) || (count !== undefined && v.length !== count) || !v.every((h) => typeof h === "string" && HASH.test(h))) throw new Error(`${key} is not a list of hashes`);
  return (v as string[]).join("");
}

interface RealmPlayer {
  readonly account_id: string;
  readonly nickname: string | null;
  readonly display_name: string;
  readonly gold: string;
  readonly wins: number;
  readonly losses: number;
  readonly battles: number;
  readonly xp: number;
  readonly rank: string;
  readonly class: string;
  readonly next_rank_xp: number | null;
  readonly tower: number;
  readonly ladder?: number;
}

interface RealmConfig {
  readonly nauarch: string;
  readonly owner: string;
  readonly games: number;
  readonly players: number;
  readonly start_gold: string;
  readonly base_entry: string;
  readonly entry_threshold: string;
  readonly bounty_bps: number;
  readonly bounty_cap: string;
  readonly lobby_timeout_blocks: number;
  readonly move_timeout_blocks: number;
  readonly reveal_timeout_blocks: number;
  readonly scored_shots: number;
}

async function json<T>(r: RealmReader, expression: string): Promise<T> {
  return JSON.parse(await r.evaluate(expression)) as T;
}

function asPlayer(p: RealmPlayer): PlayerView {
  return {
    account_id: p.account_id,
    nickname: p.nickname,
    display_name: p.display_name,
    gold: p.gold,
    games_vs_nauarch: p.battles,
    wins: p.wins,
    losses: p.losses,
    last_result: null,
    fav_zone: null,
    flagship: p.account_id,
    ladder: p.ladder ?? 0,
  };
}

function asShip(p: RealmPlayer): ShipStatsView {
  return {
    token_id: p.account_id,
    owner_id: p.account_id,
    captain: p.display_name,
    class: p.class,
    rank: p.rank,
    xp: p.xp,
    next_rank_xp: p.next_rank_xp,
    wins: p.wins,
    losses: p.losses,
    sunk: p.tower,
    frozen: false,
  };
}

function asConfig(c: RealmConfig): ConfigView {
  return {
    owner: c.owner,
    nauarch: c.nauarch,
    games: c.games,
    players: c.players,
    settings: {
      start_gold: c.start_gold,
      base_entry: c.base_entry,
      entry_threshold: c.entry_threshold,
      bounty_bps: c.bounty_bps,
      bounty_cap: c.bounty_cap,
      lobby_timeout_blocks: c.lobby_timeout_blocks,
      move_timeout_blocks: c.move_timeout_blocks,
      reveal_timeout_blocks: c.reveal_timeout_blocks,
      scored_shots: c.scored_shots,
    },
  };
}

async function player(r: RealmReader, addr: string): Promise<RealmPlayer | null> {
  return json<RealmPlayer | null>(r, `PlayerJSON(address("${addr}"))`);
}

export async function realmView(r: RealmReader, method: string, args: object): Promise<unknown> {
  switch (method) {
    case "get_player": {
      const p = await player(r, address(args, "account_id"));
      return p ? asPlayer(p) : null;
    }
    case "get_ship": {
      const p = await player(r, address(args, "token_id"));
      return p ? asShip(p) : null;
    }
    case "active_game_of": {
      const id = Number(await r.evaluate(`ActiveBattleOf(address("${address(args, "account_id")}"))`));
      return id > 0 ? id : null;
    }
    case "get_game":
      return json<GameView | null>(r, `GameJSON(${int(args, "game_id", 1)})`);
    case "get_history":
      return json<ShotView[]>(r, `HistoryJSON(${int(args, "game_id", 1)})`);
    case "get_battle": {
      const id = int(args, "game_id", 1);
      const [game, history] = await Promise.all([json<GameView | null>(r, `GameJSON(${id})`), json<ShotView[]>(r, `HistoryJSON(${id})`)]);
      return game ? { game, history } : null;
    }
    case "games_since": {
      const from = int(args, "from_id", 1);
      const limit = int(args, "limit", 1, GAMES_PAGE_MAX);
      const ids = Array.from({ length: limit }, (_, i) => from + i);
      const games = await Promise.all(ids.map((id) => json<GameView | null>(r, `GameJSON(${id})`)));
      return games.filter((g): g is GameView => g !== null);
    }
    case "config":
      return asConfig(await json<RealmConfig>(r, "ConfigJSON()"));
    case "duel_timeout":
      return (await json<RealmConfig>(r, "ConfigJSON()")).lobby_timeout_blocks;
    case "treasury":
      return json<unknown>(r, "TreasuryJSON()");
    case "admiralty":
      return json<unknown>(r, "AdmiraltyJSON()");
    case "relics":
      return json<unknown>(r, `RelicsJSON(address("${address(args, "account_id")}"))`);
    case "catalog":
      return json<unknown>(r, "CatalogJSON()");
    case "season": {
      const n = (args as { season?: unknown }).season;
      return json<unknown>(r, `SeasonJSON(${n === undefined ? -1 : int(args, "season", 0)})`);
    }
    case "bounties":
      return json<unknown>(r, `BountiesJSON(address("${address(args, "account_id")}"))`);
    case "ship_svg":
      return null;
    case "relic_art": {
      const token = (args as { token?: unknown }).token;
      if (typeof token !== "string" || !RELIC_TOKEN.test(token)) throw new Error("token is not a relic");
      const page = await r.evaluate(`Render("relic/${token}")`);
      const b64 = /data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)/.exec(page)?.[1];
      return b64 ? atob(b64) : null;
    }
    default:
      throw new Error(`the realm has no view called ${method}`);
  }
}

export function realmCall(method: string, args: object): RealmCall {
  const gas = PLAYER_GAS;
  switch (method) {
    case "challenge":
      return { fn: "ChallengeNauarch", args: [hash(args, "root"), String(int(args, "tier", 0, 3))], gas };
    case "open_duel":
      return { fn: "OpenBattle", args: [hash(args, "root"), hex(args, "invite_key", 32)], gas };
    case "join_duel":
      return { fn: "JoinBattle", args: [String(int(args, "game_id", 1)), hash(args, "root"), hex(args, "signature", 64)], gas };
    case "fire":
      return { fn: "Fire", args: [String(int(args, "game_id", 1)), String(int(args, "index", 0, 99))], gas: FIRE_GAS };
    case "answer": {
      const next = (args as { then_fire?: unknown }).then_fire;
      const cell = int(args, "cell", 0, 1);
      return {
        fn: "Answer",
        args: [String(int(args, "game_id", 1)), String(int(args, "index", 0, 99)), cell === 1 ? "true" : "false", hash(args, "salt"), hashes(args, "proof"), next === undefined ? "-1" : String(int(args, "then_fire", 0, 99))],
        gas: ANSWER_GAS,
      };
    }
    case "reveal": {
      const cells = (args as { cells?: unknown }).cells;
      if (typeof cells !== "string" || !/^[01]{100}$/.test(cells)) throw new Error("cells must be 100 digits of 0 and 1");
      return { fn: "Reveal", args: [String(int(args, "game_id", 1)), cells, hashes(args, "salts", 100)], gas: REVEAL_GAS };
    }
    case "set_nickname": {
      const nick = (args as { nickname?: unknown }).nickname;
      if (typeof nick !== "string" || !validNickname(nick)) throw new Error(`nickname must be ${NICK_HINT}`);
      return { fn: "SetNickname", args: [nick], gas };
    }
    case "claim_skin": {
      const name = pattern(args, "name", SKIN);
      const price = int(args, "price", 0);
      return { fn: "ClaimSkin", args: [name], gas, ...(price > 0 ? { send: price } : {}) };
    }
    case "claim_season":
      return { fn: "ClaimSeasonSkin", args: [String(int(args, "season", 0))], gas };
    case "claim_flagship":
      return { fn: "ClaimFlagship", args: [], gas };
    case "claim_medal":
      return { fn: "ClaimMedal", args: [pattern(args, "kind", MEDAL)], gas };
    case "find_cove":
      return { fn: "FindCove", args: [], gas };
    case "equip_skin": {
      const token = (args as { token?: unknown }).token;
      if (token !== "" && (typeof token !== "string" || !SKIN_TOKEN.test(token))) throw new Error("token is not a skin");
      return { fn: "EquipSkin", args: [token as string], gas };
    }
    case "give_relic": {
      const token = pattern(args, "token", SKIN_TOKEN);
      return { fn: "GiveRelic", args: [address(args, "to"), token], gas };
    }
    case "resign":
      return { fn: "Resign", args: [String(int(args, "game_id", 1))], gas };
    case "claim_timeout":
      return { fn: "ClaimTimeout", args: [String(int(args, "game_id", 1))], gas };
    default:
      throw new Error(`the realm has no move called ${method}`);
  }
}
