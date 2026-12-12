import { ed25519 } from "@noble/curves/ed25519.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it, vi } from "vitest";
import { decodeBoard } from "@/lib/board";
import type { Caller, CallResult, Viewer } from "@/lib/chain";
import type { GameView, PublicMove, ShotView } from "@/lib/views";
import type { NauarchEvidence } from "@/lib/proofs";
import { placeFleet, seededRng, ships } from "@/lib/fleet";
import { boardKey } from "@/lib/guest";
import { buildTree, fromHex, rootFromProof, toHex } from "@/lib/merkle";
import { memoryStorage } from "@/lib/storage";
import { GameSession, isNetworkError, isStale, rewardsBetween, verifiedFleet } from "./session";
import { battleKey, loadBattle, openBattle } from "./resume";
import { clockText } from "@/ui/TurnClock";
import { newBoard, revealArgs } from "@/lib/board";

const ME = "g10xcqpzrky6eff2g52qdye53xkk9jxkvrjuxlp8";
const NAU = "g1a0qwuze2h85zw7nqpsj3ga0z9geyrgwpyrm3m2";
const FRIEND = "g1g975h6gdx5mryeac72h6lj2nzygugxhye65gfe";
const STRANGER = "g13zxmh4ue370cp48c9d8eeek43qhnzzhvd4jutg";
const SHIP = placeFleet(seededRng(7)).findIndex((c) => c === 1);
const WATER = placeFleet(seededRng(7)).findIndex((c, i) => c === 0 && i !== 0);


const battle = (over: Partial<GameView>): GameView => ({
  id: 4, mode: "VsNauarch", a: ME, b: NAU, root_a: null, root_b: null, status: "Playing", turn: ME, deadline_block: 1,
  winner: null, finish_reason: null, hits_on_a: 0, hits_on_b: 0, shots: 0, pending_index: null, revealed_a: false,
  revealed_b: false, created_block: 1, stake: "0", ...over,
});

const inviteMessage = (id: number, captain: string): Uint8Array => utf8ToBytes(`nauarch-invite:${id}:${captain}`);

class FakeRealm implements Viewer, Caller {
  readonly accountId = ME;
  readonly calls: string[] = [];
  game: GameView | null = null;
  history: ShotView[] = [];
  moves: PublicMove[] = [];
  enemy = placeFleet(seededRng(99));
  failNext: string | null = null;
  landButTimeOut = false;
  gold = "100";
  xp = 0;
  claims = 0;
  inviteKey: string | null = null;
  slowAnswers = false;
  coveFound = false;

  async view<T>(method: string, args: Record<string, unknown> = {}): Promise<T> {
    const out: Record<string, unknown> = {
      active_game_of: this.game && this.game.status !== "Finished" ? this.game.id : null,
      get_game: this.game && args.game_id === this.game.id ? { ...this.game } : null,
      get_history: this.history.map((s) => ({ ...s })),
      get_battle: this.game && args.game_id === this.game.id ? { game: { ...this.game }, history: this.history.map((s) => ({ ...s })) } : null,
      get_player: { account_id: args.account_id, nickname: null, display_name: args.account_id === ME ? "Captain" : "Ishmael", gold: this.gold, games_vs_nauarch: 0, wins: 0, losses: 0, last_result: null, fav_zone: null, flagship: args.account_id },
      get_ship: { token_id: args.token_id, owner_id: args.token_id, captain: "Captain", class: "c", rank: this.xp >= 100 ? "Lieutenant" : "Ensign", xp: this.xp, next_rank_xp: 100, wins: 0, losses: 0, sunk: 0, frozen: false },
    };
    return out[method] as T;
  }

  async call(method: string, args: Record<string, unknown>): Promise<CallResult> {
    this.calls.push(method);
    if (this.failNext) {
      const error = this.failNext;
      this.failNext = null;
      return { txHash: null, ok: false, error };
    }
    if (this.landButTimeOut) {
      this.landButTimeOut = false;
      this.calls.pop();
      const landed = await this.call(method, args);
      return { ...landed, ok: false, value: undefined, error: "request timed out" };
    }
    const tx = `tx${this.calls.length}`;
    const g = this.game;
    const refuse = (error: string): CallResult => ({ txHash: tx, ok: false, error: `nauarch: ${error}` });
    switch (method) {
      case "challenge":
        this.game = battle({ root_a: String(args.root), root_b: "bb", stake: "10" });
        return { txHash: tx, ok: true, value: 4 };
      case "open_duel":
        this.game = battle({ mode: "PvP", b: "", root_a: String(args.root), status: "Waiting", turn: "" });
        this.inviteKey = String(args.invite_key);
        return { txHash: tx, ok: true, value: 4 };
      case "join_duel": {
        if (!g || g.id !== args.game_id || g.status !== "Waiting") return refuse("battle is not open to join");
        if (g.a === ME) return refuse("you cannot join your own battle");
        if (this.inviteKey && !ed25519.verify(fromHex(String(args.signature)), inviteMessage(g.id, ME), fromHex(this.inviteKey))) return refuse("invite key or signature is not valid for this captain");
        g.b = ME;
        g.root_b = String(args.root);
        g.status = "Playing";
        g.turn = ME;
        return { txHash: tx, ok: true };
      }
      case "claim_timeout":
        this.claims += 1;
        return refuse("deadline has not passed");
      case "fire": {
        if (!g || g.turn !== ME || g.pending_index !== null) return refuse("not your turn");
        const index = Number(args.index);
        const hit = this.enemy[index] === 1;
        if (this.slowAnswers) {
          this.history.push({ n: g.shots++, by: ME, index, result: "Pending", block: 2, source: "Player" });
          g.pending_index = index;
          g.turn = NAU;
          return { txHash: tx, ok: true };
        }
        this.history.push({ n: g.shots++, by: ME, index, result: hit ? "Hit" : "Miss", block: 2, source: "Player" });
        if (hit) g.hits_on_b++;
        g.turn = NAU;
        return { txHash: tx, ok: true };
      }
      case "answer": {
        if (!g || g.pending_index === null) return refuse("there is no shot to answer");
        if (g.pending_index !== Number(args.index)) return refuse("answer is for another cell");
        const root = rootFromProof(Number(args.index), Number(args.cell), fromHex(String(args.salt)), (args.proof as string[]).map(fromHex));
        if (toHex(root) !== (g.a === ME ? g.root_a : g.root_b)) return refuse("proof does not match the sealed board");
        if (args.then_fire !== undefined && Number(args.cell) === 1) return refuse("a hit keeps the turn with the shooter, so no shot can follow it");
        const last = this.history[this.history.length - 1] as ShotView;
        last.result = Number(args.cell) === 1 ? "Hit" : "Miss";
        g.pending_index = null;
        g.turn = ME;
        if (args.then_fire !== undefined) {
          const index = Number(args.then_fire);
          const hit = this.enemy[index] === 1;
          this.history.push({ n: g.shots++, by: ME, index, result: hit ? "Hit" : "Miss", block: 2, source: "Player" });
          if (hit) g.hits_on_b++;
          g.turn = NAU;
        }
        return { txHash: tx, ok: true };
      }
      case "reveal":
        if (!g) return refuse("no such battle");
        if (g.a === ME) g.revealed_a = true;
        else g.revealed_b = true;
        g.status = "Finished";
        return { txHash: tx, ok: true };
      case "find_cove":
        return this.coveFound ? refuse("that medal is already in your cabin") : ((this.coveFound = true), { txHash: tx, ok: true, value: "medal/smuggler/7" });
      case "resign":
        if (!g) return refuse("no such battle");
        g.status = "Revealing";
        g.winner = g.a === ME ? g.b : g.a;
        return { txHash: tx, ok: true };
      default:
        return { txHash: tx, ok: false, error: `the realm has no move called ${method}` };
    }
  }

  nauarchFires(index: number, line: string): void {
    const g = this.game as GameView;
    this.history.push({ n: g.shots++, by: NAU, index, result: "Pending", block: 3, source: "Model" });
    g.pending_index = index;
    g.turn = ME;
    this.moves.push({ kind: "challenge", source: "Builtin", line, tx: `nauarch${this.moves.length}`, at: Date.now() });
  }

  reveal: NauarchEvidence["reveal"] = null;
  hang = false;
  sunk: number[][] = [];

  evidence = async (id: number): Promise<NauarchEvidence | null> => {
    if (this.hang) throw new Error("timeout");
    return this.game && this.game.id === id ? { root: this.game.root_b, answers: [], reveal: this.reveal, moves: this.moves, sunk: this.sunk, aims: [] } : null;
  };
}

function setup() {
  const chain = new FakeRealm();
  const store = memoryStorage();
  const session = new GameSession({ accountId: ME, viewer: chain, caller: chain, store, evidence: chain.evidence });
  return { chain, store, session };
}

describe("GameSession", () => {
  it("finds the smugglers' cove once and hands back the medal id", async () => {
    const { chain, session } = setup();
    expect(await session.findCove()).toEqual({ kind: "found", medal: "medal/smuggler/7" });
    expect(chain.calls).toEqual(["find_cove"]);
    expect(await session.findCove()).toEqual({ kind: "known" });
    expect(session.snapshot.error).toBeNull();
    chain.failNext = "network down";
    expect(await session.findCove()).toEqual({ kind: "failed" });
  });

  it("opens a battle with the sealed board root and keeps the board only in this browser", async () => {
    const { chain, store, session } = setup();
    const cells = placeFleet(seededRng(7));
    expect(await session.start(cells)).toBe(true);
    expect(chain.calls).toEqual(["challenge"]);
    expect(session.snapshot.step).toEqual({ kind: "fire" });
    expect(store.get(boardKey(ME, "next"))).toBeNull();
    const saved = decodeBoard(store.get(boardKey(ME, 4)) ?? "");
    expect(saved?.cells).toEqual(cells);
    expect(chain.game?.root_a).toBe(saved && toHex(saved.tree.root));
  });

  it("fires, then answers the Nauarch with a proof and shows his line with its transaction", async () => {
    const { chain, session } = setup();
    const cells = placeFleet(seededRng(7));
    await session.start(cells);
    const target = chain.enemy.indexOf(1);
    expect(await session.fire(target)).toBe(true);
    expect(session.snapshot.marks.enemy.get(target)).toBe("hit");
    expect(session.snapshot.step).toEqual({ kind: "thinking" });
    const mine = cells.indexOf(1);
    chain.nauarchFires(mine, "The left edge again, Captain?");
    await session.tick();
    expect(chain.calls.at(-1)).toBe("answer");
    await session.tick();
    expect(session.snapshot.marks.mine.get(mine)).toBe("hit");
    expect(session.snapshot.lines).toEqual([expect.objectContaining({ text: "The left edge again, Captain?", kind: "challenge", tx: "nauarch0" })]);
    expect(session.snapshot.step).toEqual({ kind: "fire" });
  });

  it("keeps answering the Nauarch when the harbour is down", async () => {
    const { chain, session } = setup();
    await session.start(placeFleet(seededRng(7)));
    await session.fire(0);
    chain.hang = true;
    chain.nauarchFires(SHIP, "x");
    await session.tick();
    expect(chain.calls.at(-1)).toBe("answer");
  });

  it("holds back the answer to his miss and sends it with the next shot", async () => {
    let t = 0;
    const chain = new FakeRealm();
    const session = new GameSession({ accountId: ME, viewer: chain, caller: chain, store: memoryStorage(), evidence: chain.evidence, now: () => t });
    await session.start(placeFleet(seededRng(7)));
    await session.fire(0);
    chain.nauarchFires(WATER, "x");
    await session.tick();
    expect(session.snapshot.step).toEqual({ kind: "fire" });
    expect(session.snapshot.marks.mine.get(WATER)).toBe("miss");
    expect(chain.calls.filter((c) => c === "answer")).toHaveLength(0);
    const before = chain.calls.length;
    expect(await session.fire(3)).toBe(true);
    expect(chain.calls.slice(before)).toEqual(["answer"]);
    expect(chain.history.at(-1)).toMatchObject({ by: ME, index: 3 });
    expect(chain.history.at(-2)).toMatchObject({ index: WATER, result: "Miss" });
  });

  it("ignores a lagging read that does not yet show a shot the chain accepted", async () => {
    const { chain, session } = setup();
    await session.start(placeFleet(seededRng(7)));
    expect(await session.fire(5)).toBe(true);
    const fresh = session.snapshot.history.length;
    chain.history.pop();
    (chain.game as GameView).shots -= 1;
    (chain.game as GameView).turn = ME;
    await session.tick();
    expect(session.snapshot.history.length).toBe(fresh);
  });

  it("answers on its own when the captain waits too long to fire", async () => {
    let t = 0;
    const chain = new FakeRealm();
    const session = new GameSession({ accountId: ME, viewer: chain, caller: chain, store: memoryStorage(), evidence: chain.evidence, now: () => t });
    await session.start(placeFleet(seededRng(7)));
    await session.fire(0);
    chain.nauarchFires(WATER, "x");
    await session.tick();
    expect(chain.calls.filter((c) => c === "answer")).toHaveLength(0);
    t += 21_000;
    await session.tick();
    expect(chain.calls.filter((c) => c === "answer")).toHaveLength(1);
    expect(session.snapshot.step).toEqual({ kind: "fire" });
  });

  it("backs off after a failed answer instead of resending every poll", async () => {
    let t = 0;
    const chain = new FakeRealm();
    const session = new GameSession({ accountId: ME, viewer: chain, caller: chain, store: memoryStorage(), evidence: chain.evidence, now: () => t });
    await session.start(placeFleet(seededRng(7)));
    await session.fire(0);
    chain.nauarchFires(SHIP, "x");
    chain.failNext = "network glitch";
    await session.tick();
    await session.tick();
    await session.tick();
    expect(chain.calls.filter((c) => c === "answer")).toHaveLength(1);
    t += 10_000;
    await session.tick();
    expect(chain.calls.filter((c) => c === "answer")).toHaveLength(2);
  });

  it("refuses to fire out of turn or twice at a cell", async () => {
    const { chain, session } = setup();
    await session.start(placeFleet(seededRng(7)));
    await session.fire(0);
    expect(await session.fire(1)).toBe(false);
    chain.nauarchFires(55, "x");
    await session.tick();
    await session.tick();
    expect(await session.fire(0)).toBe(false);
    expect(chain.calls.filter((c) => c === "fire")).toHaveLength(1);
  });

  it("keeps a move it sent when the read that follows times out", async () => {
    const chain = new FakeRealm();
    let slow = true;
    const viewer = { view: <T,>(method: string, args?: Record<string, unknown>): Promise<T> => (slow ? Promise.reject(new Error("realm read timed out")) : chain.view<T>(method, args)) } as Viewer;
    const session = new GameSession({ accountId: ME, viewer, caller: chain, store: memoryStorage(), evidence: chain.evidence });
    await expect(session.start(placeFleet(seededRng(7)))).resolves.toBe(true);
    expect(session.snapshot.gameId).toBe(4);
    await expect(session.resign()).resolves.toBeUndefined();
    expect(chain.calls).toEqual(["challenge", "resign"]);
    slow = false;
    await session.poll();
    expect(session.snapshot.offline).toBe(false);
  });

  it("stays quiet when a move arrives after the battle was already decided", async () => {
    const { chain, session } = setup();
    await session.start(placeFleet(seededRng(7)));
    chain.failNext = "nauarch: battle is already decided";
    await session.resign();
    expect(session.snapshot.error).toBeNull();
  });

  it("times the turn clock by how fast the chain is really making blocks", async () => {
    const chain = new FakeRealm();
    const session = new GameSession({ accountId: ME, viewer: chain, caller: chain, store: memoryStorage(), evidence: chain.evidence, now: () => 1_000_000, height: async () => 100, blockMs: async () => 3600 });
    await session.start(placeFleet(seededRng(7)));
    chain.game = { ...(chain.game as GameView), deadline_block: 280 };
    await session.poll();
    expect(session.snapshot.deadlineAt).toBe(1_000_000 + 180 * 3600);
  });

  it("shows no turn clock when the pace of blocks is unknown", async () => {
    const chain = new FakeRealm();
    const session = new GameSession({ accountId: ME, viewer: chain, caller: chain, store: memoryStorage(), evidence: chain.evidence, height: async () => 100, blockMs: () => Promise.reject(new Error("offline")) });
    await session.start(placeFleet(seededRng(7)));
    chain.game = { ...(chain.game as GameView), deadline_block: 280 };
    await session.poll();
    expect(session.snapshot.deadlineAt).toBeNull();
  });

  it("reveals after resigning and returns to the harbour", async () => {
    const { chain, session } = setup();
    await session.start(placeFleet(seededRng(7)));
    await session.resign();
    expect(chain.calls).toContain("reveal");
    await session.tick();
    expect(session.snapshot.step).toEqual({ kind: "done" });
    session.leave();
    expect(session.snapshot.gameId).toBeNull();
  });

  it("sends a reveal only once even when a lagging node still shows the fleet unrevealed", async () => {
    const { chain, session } = setup();
    await session.start(placeFleet(seededRng(7)));
    await session.resign();
    const game = chain.game as GameView;
    chain.game = { ...game, revealed_a: false };
    await session.tick();
    await session.tick();
    expect(chain.calls.filter((c) => c === "reveal")).toHaveLength(1);
  });

  it("shows a sunk ship as soon as the Nauarch announces it, and only if every cell is a hit", async () => {
    const { chain, session } = setup();
    await session.start(placeFleet(seededRng(7)));
    const target = chain.enemy.indexOf(1);
    chain.sunk = [[target], [98, 99]];
    await session.fire(target);
    await session.tick();
    expect(session.snapshot.announcedSunk).toEqual([[target]]);
  });

  it("ignores a game view older than the one it already showed", () => {
    const base = { id: 4, status: "Playing", shots: 5, pending_index: null, revealed_a: false, revealed_b: false, root_a: "a", root_b: "b" } as GameView;
    expect(isStale({ ...base, shots: 4 }, base)).toBe(true);
    expect(isStale({ ...base, pending_index: 7 }, base)).toBe(true);
    expect(isStale({ ...base, shots: 6, pending_index: 7 }, base)).toBe(false);
    expect(isStale({ ...base, status: "Waiting" }, base)).toBe(true);
    expect(isStale({ ...base, id: 5, shots: 0 }, base)).toBe(false);
    expect(clockText(65_400)).toBe("1:06");
    expect(clockText(-5)).toBe("0:00");
  });

  it("resumes an open battle after a reload", async () => {
    const { chain, store, session } = setup();
    await session.start(placeFleet(seededRng(7)));
    const fresh = new GameSession({ accountId: ME, viewer: chain, caller: chain, store, evidence: chain.evidence });
    await fresh.tick();
    expect(fresh.snapshot.gameId).toBe(4);
    expect(fresh.snapshot.step).toEqual({ kind: "fire" });
    expect(fresh.snapshot.board?.cells).toEqual(placeFleet(seededRng(7)));
  });

  it("adopts a board saved before the battle id came back, but only if its root matches", async () => {
    const { chain, store } = setup();
    const cells = placeFleet(seededRng(7));
    const board = newBoard(cells);
    await chain.call("challenge", { root: toHex(board.tree.root) });
    store.set(boardKey(ME, "next"), JSON.stringify({ cells, salts: board.salts.map(toHex) }));
    const back = new GameSession({ accountId: ME, viewer: chain, caller: chain, store, evidence: chain.evidence });
    await back.tick();
    expect(back.snapshot.board?.cells).toEqual(cells);
    expect(store.get(boardKey(ME, "next"))).toBeNull();
    const other = setup();
    await other.chain.call("challenge", { root: "ab".repeat(32) });
    other.store.set(boardKey(ME, "next"), JSON.stringify({ cells, salts: board.salts.map(toHex) }));
    const stranger = new GameSession({ accountId: ME, viewer: other.chain, caller: other.chain, store: other.store, evidence: other.chain.evidence });
    await stranger.tick();
    expect(stranger.snapshot.step).toEqual({ kind: "lost-board" });
  });

  it("tells a broken browser state apart from a lost connection", async () => {
    expect(isNetworkError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isNetworkError(new Error("view get_game timed out"))).toBe(true);
    expect(isNetworkError(new Error("HTTP 503"))).toBe(true);
    expect(isNetworkError(new Error("bad salt length"))).toBe(false);
    const { session } = setup();
    const broken = { view: async () => Promise.reject(new Error("bad salt length")) } as unknown as Viewer;
    const s = new GameSession({ accountId: ME, viewer: broken, caller: broken as unknown as Caller, store: memoryStorage(), evidence: async () => null });
    await s.poll();
    expect(s.snapshot.offline).toBe(false);
    expect(s.snapshot.error).toMatch(/Reload the page/);
    expect(session.snapshot.offline).toBe(false);
  });

  it("drops a shot that never reached the chain instead of waiting on it forever", async () => {
    const { chain, session } = setup();
    await session.start(placeFleet(seededRng(7)));
    expect(session.snapshot.step).toEqual({ kind: "fire" });
    chain.failNext = "rate limited";
    expect(await session.fire(5)).toBe(false);
    expect(session.snapshot.step).toEqual({ kind: "fire" });
    expect(session.snapshot.marks.aiming).toBeNull();
    await session.tick();
    expect(session.snapshot.step).toEqual({ kind: "fire" });
    expect(await session.fire(5)).toBe(true);
  });

  it("reopens a left battle from the browser before any chain read and forgets it once the battle ends", async () => {
    const { chain, store, session } = setup();
    await session.start(placeFleet(seededRng(7)));
    const silent = { view: async () => new Promise<never>(() => undefined) } as unknown as Viewer;
    const back = new GameSession({ accountId: ME, viewer: silent, caller: chain, store, evidence: chain.evidence });
    expect(back.snapshot.gameId).toBe(4);
    expect(back.snapshot.step).toEqual({ kind: "fire" });
    expect(back.snapshot.board).not.toBeNull();
    expect(openBattle(store)).toBeNull();
    store.set("nauarch.gno.account.v1", JSON.stringify({ accountId: ME }));
    expect(openBattle(store)).toBe(4);

    chain.game = { ...(chain.game as GameView), status: "Finished", winner: NAU };
    await session.tick();
    expect(new GameSession({ accountId: ME, viewer: silent, caller: chain, store, evidence: chain.evidence }).snapshot.gameId).toBeNull();
  });

  it("ignores a saved battle that belongs to someone else", () => {
    const store = memoryStorage({ [battleKey(ME)]: JSON.stringify({ game: { id: 3, status: "Playing", a: STRANGER, b: NAU }, history: [] }) });
    expect(loadBattle(store, ME)).toBeNull();
    expect(loadBattle(memoryStorage({ [battleKey(ME)]: "{not json" }), ME)).toBeNull();
  });

  it("shows the Nauarch fleet only when his reveal matches the committed root", async () => {
    const { chain, session } = setup();
    await session.start(placeFleet(seededRng(7)));
    const his = newBoard(chain.enemy);
    const r = revealArgs(his, 4);
    const g = chain.game as GameView;
    g.root_b = toHex(his.tree.root);
    g.revealed_b = true;
    g.status = "Revealing";
    g.winner = ME;
    chain.reveal = { cells: r.cells, salts: r.salts, tx: "rv" };
    await session.tick();
    expect(session.snapshot.enemyFleet?.flat().sort((a, b) => a - b)).toEqual(chain.enemy.flatMap((c, i) => (c ? [i] : [])));
    expect(verifiedFleet(r.cells, r.salts, "00".repeat(32))).toBeNull();
    expect(verifiedFleet("1".repeat(100), r.salts, g.root_b)).toBeNull();
  });

  it("flags the network as down only after it fails twice in a row, and recovers", async () => {
    const { chain, session } = setup();
    const view = chain.view.bind(chain);
    chain.view = async () => {
      throw new Error("fetch failed");
    };
    await session.poll();
    expect(session.snapshot.offline).toBe(false);
    await session.poll();
    expect(session.snapshot.offline).toBe(true);
    chain.view = view;
    await session.poll();
    expect(session.snapshot.offline).toBe(false);
  });

  it("reports a lost board and friendly errors", async () => {
    const { chain, store, session } = setup();
    chain.failNext = "nauarch: the Nauarch has not taken command yet";
    expect(await session.start(placeFleet(seededRng(7)))).toBe(false);
    expect(session.snapshot.error).toMatch(/not taken command/);
    await session.start(placeFleet(seededRng(7)));
    store.remove(boardKey(ME, 4));
    const fresh = new GameSession({ accountId: ME, viewer: chain, caller: chain, store, evidence: chain.evidence });
    await fresh.tick();
    expect(fresh.snapshot.step).toEqual({ kind: "lost-board" });
  });
});

describe("instant result", () => {
  function quick(lie: boolean) {
    const chain = new FakeRealm();
    chain.slowAnswers = true;
    const salts = Array.from({ length: 100 }, (_, i) => new Uint8Array(32).fill(i));
    const tree = buildTree(chain.enemy, salts);
    const quickAnswer = async (_id: number, index: number) => ({ idx: index, cell: lie ? 1 - (chain.enemy[index] as number) : (chain.enemy[index] as number), salt: toHex(salts[index] as Uint8Array), proof: tree.proof(index).map(toHex) });
    const session = new GameSession({ accountId: ME, viewer: chain, caller: chain, store: memoryStorage(), evidence: chain.evidence, quickAnswer });
    return { chain, session, root: toHex(tree.root) };
  }

  it("shows the result the moment the Nauarch's proof checks out against his committed root", async () => {
    const { chain, session, root } = quick(false);
    await session.start(placeFleet(seededRng(7)));
    (chain.game as GameView).root_b = root;
    await session.tick();
    const target = chain.enemy.indexOf(1);
    expect(await session.fire(target)).toBe(true);
    await vi.waitFor(() => expect(session.snapshot.marks.enemy.get(target)).toBe("hit"));
    expect(chain.history.at(-1)?.result).toBe("Pending");
  });

  it("after a proven hit takes the next target at once and fires it as soon as the chain gives the turn back", async () => {
    const { chain, session, root } = quick(false);
    await session.start(placeFleet(seededRng(7)));
    const g = chain.game as GameView;
    g.root_b = root;
    await session.tick();
    const ships = chain.enemy.flatMap((c, i) => (c === 1 ? [i] : []));
    const first = ships[0] as number;
    const next = ships[1] as number;
    await session.fire(first);
    await vi.waitFor(() => expect(session.snapshot.canQueue).toBe(true));
    expect(await session.fire(next)).toBe(true);
    expect(session.snapshot.queued).toBe(next);
    expect(session.snapshot.marks.aiming).toBe(next);
    expect(chain.calls.filter((c) => c === "fire")).toHaveLength(1);
    const shot = chain.history.at(-1)!;
    shot.result = "Hit";
    g.pending_index = null;
    g.turn = ME;
    await session.tick();
    expect(chain.calls.filter((c) => c === "fire")).toHaveLength(2);
    expect(chain.history.at(-1)?.index).toBe(next);
    expect(session.snapshot.queued).toBeNull();
  });

  it("drops a chain read that started before the shot, so a shown result never flickers away", async () => {
    const { chain, session, root } = quick(false);
    await session.start(placeFleet(seededRng(7)));
    (chain.game as GameView).root_b = root;
    await session.tick();
    const target = chain.enemy.indexOf(0);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const view = chain.view.bind(chain);
    let held = false;
    chain.view = async <T,>(method: string, args?: Record<string, unknown>): Promise<T> => {
      if (method === "get_battle" && !held) {
        held = true;
        const before = await view<T>(method, args);
        await gate;
        return before;
      }
      return view<T>(method, args);
    };
    let landFire: () => void = () => undefined;
    const fireGate = new Promise<void>((r) => (landFire = r));
    const call = chain.call.bind(chain);
    chain.call = async (method: string, args: Record<string, unknown>) => {
      if (method === "fire") await fireGate;
      return call(method, args);
    };
    const slowPoll = session.tick();
    await new Promise((r) => setTimeout(r, 0));
    const firing = session.fire(target);
    await vi.waitFor(() => expect(session.snapshot.marks.enemy.get(target)).toBe("miss"));
    release();
    await slowPoll;
    expect(session.snapshot.marks.enemy.get(target)).toBe("miss");
    landFire();
    await firing;
    expect(session.snapshot.marks.enemy.get(target)).toBe("miss");
  });

  it("keeps a proven result when a chain read finishes its slow clock lookup afterwards", async () => {
    const chain = new FakeRealm();
    chain.slowAnswers = true;
    const salts = Array.from({ length: 100 }, (_, i) => new Uint8Array(32).fill(i));
    const tree = buildTree(chain.enemy, salts);
    let slow = false;
    let release: () => void = () => undefined;
    let inLookup: () => void = () => undefined;
    const lookupStarted = new Promise<void>((r) => (inLookup = r));
    const height = async (): Promise<number> => {
      if (slow) {
        inLookup();
        await new Promise<void>((r) => (release = r));
      }
      return 1;
    };
    const quickAnswer = async (_id: number, index: number) => {
      await lookupStarted;
      return { idx: index, cell: chain.enemy[index] as number, salt: toHex(salts[index] as Uint8Array), proof: tree.proof(index).map(toHex) };
    };
    const session = new GameSession({ accountId: ME, viewer: chain, caller: chain, store: memoryStorage(), evidence: chain.evidence, quickAnswer, height, blockMs: async () => 3600 });
    await session.start(placeFleet(seededRng(7)));
    (chain.game as GameView).root_b = toHex(tree.root);
    await session.tick();
    const target = chain.enemy.indexOf(0);
    slow = true;
    (chain.game as GameView).deadline_block += 5;
    const firing = session.fire(target);
    await vi.waitFor(() => expect(session.snapshot.marks.enemy.get(target)).toBe("miss"));
    release();
    await firing;
    expect(session.snapshot.marks.enemy.get(target)).toBe("miss");
  });

  it("never marks its own pending shot as a miss when the game view and the history come from different blocks", async () => {
    const { chain, session } = setup();
    const cells = placeFleet(seededRng(7));
    await session.start(cells);
    const g = chain.game as GameView;
    const water = cells.indexOf(0);
    const mine = chain.enemy.indexOf(1);
    g.turn = ME;
    g.pending_index = water;
    g.shots = 2;
    chain.history.push({ n: 0, by: NAU, index: water, result: "Pending", block: 2, source: "Model" });
    chain.history.push({ n: 1, by: ME, index: mine, result: "Pending", block: 3, source: "Player" });
    await session.tick();
    expect(session.snapshot.marks.enemy.get(mine)).toBeUndefined();
  });

  it("knows a ship is sunk the moment the proof of its last cell arrives", async () => {
    const chain = new FakeRealm();
    chain.slowAnswers = true;
    const salts = Array.from({ length: 100 }, (_, i) => new Uint8Array(32).fill(i));
    const tree = buildTree(chain.enemy, salts);
    const single = ships(chain.enemy).find((x) => x.length === 1)?.[0] as number;
    const quickAnswer = async (_id: number, index: number) => ({ idx: index, cell: chain.enemy[index] as number, salt: toHex(salts[index] as Uint8Array), proof: tree.proof(index).map(toHex), sunk: index === single ? [single] : null });
    const session = new GameSession({ accountId: ME, viewer: chain, caller: chain, store: memoryStorage(), evidence: chain.evidence, quickAnswer });
    await session.start(placeFleet(seededRng(7)));
    (chain.game as GameView).root_b = toHex(tree.root);
    await session.tick();
    await session.fire(single);
    await vi.waitFor(() => expect(session.snapshot.marks.enemy.get(single)).toBe("hit"));
    expect(session.snapshot.announcedSunk).toEqual([[single]]);
  });

  it("ignores an answer whose proof does not match the root", async () => {
    const { chain, session, root } = quick(true);
    await session.start(placeFleet(seededRng(7)));
    (chain.game as GameView).root_b = root;
    await session.tick();
    const target = chain.enemy.indexOf(1);
    await session.fire(target);
    await new Promise((r) => setTimeout(r, 50));
    expect(session.snapshot.marks.enemy.has(target)).toBe(false);
    expect(session.snapshot.marks.aiming).toBe(target);
  });
});

describe("duels with a friend", () => {
  const INVITE = "ab".repeat(32);
  const waitingDuel = (): GameView => battle({ id: 9, mode: "PvP", a: FRIEND, b: "", root_a: "aa", status: "Waiting", turn: "" });

  it("never claims a timeout while the friend has not joined the duel yet", async () => {
    const chain = new FakeRealm();
    let t = 1_000_000;
    const session = new GameSession({ accountId: ME, viewer: chain, caller: chain, store: memoryStorage(), evidence: chain.evidence, now: () => t });
    await session.startDuel(placeFleet(seededRng(7)));
    for (let i = 0; i < 5; i++) {
      t += 600_000;
      await session.tick();
    }
    expect(session.snapshot.step).toEqual({ kind: "invite" });
    expect(chain.calls).toEqual(["open_duel"]);
  });

  it("opens a duel with the sealed board and an invite key, then waits for the friend", async () => {
    const { chain, store, session } = setup();
    expect(await session.startDuel(placeFleet(seededRng(7)))).toBe(true);
    expect(session.snapshot.step).toEqual({ kind: "invite" });
    expect(chain.calls).toEqual(["open_duel"]);
    expect(session.snapshot.invite).toMatch(/^[0-9a-f]{64}$/);
    expect(chain.inviteKey).toBe(toHex(ed25519.getPublicKey(fromHex(session.snapshot.invite as string))));
    const saved = decodeBoard(store.get(boardKey(ME, 4)) ?? "");
    expect(chain.game?.root_a).toBe(saved && toHex(saved.tree.root));
    const g = chain.game as GameView;
    g.b = FRIEND;
    g.status = "Playing";
    g.root_b = "ff";
    g.turn = FRIEND;
    await session.tick();
    expect(chain.calls).toEqual(["open_duel"]);
    expect(session.snapshot.step).toEqual({ kind: "thinking" });
    expect(session.snapshot.opponentName).toBe("Ishmael");
  });

  it("joins a friend's duel with a signed invite and fires first", async () => {
    const { chain, session, store } = setup();
    chain.game = waitingDuel();
    chain.inviteKey = toHex(ed25519.getPublicKey(fromHex(INVITE)));
    expect(await session.join(9, INVITE, placeFleet(seededRng(7)))).toBe(true);
    expect(chain.calls).toEqual(["join_duel"]);
    const saved = decodeBoard(store.get(boardKey(ME, 9)) ?? "");
    expect(chain.game.root_b).toBe(saved && toHex(saved.tree.root));
    expect(chain.game.status).toBe("Playing");
    expect(session.snapshot.step).toEqual({ kind: "fire" });
  });

  it("refuses an invite signed by a key the duel does not know", async () => {
    const { chain, session } = setup();
    chain.game = waitingDuel();
    chain.inviteKey = toHex(ed25519.getPublicKey(fromHex("cd".repeat(32))));
    expect(await session.join(9, INVITE, placeFleet(seededRng(7)))).toBe(false);
    expect(chain.game.status).toBe("Waiting");
    expect(session.snapshot.gameId).toBeNull();
    expect(session.snapshot.error).toMatch(/not valid/);
  });

  it("shares a proven answer the moment a friend's shot lands, so they see the result without waiting for the chain", async () => {
    const chain = new FakeRealm();
    const shared: { idx: number; cell: number; salt: string; proof: readonly string[] }[] = [];
    const session = new GameSession({ accountId: ME, viewer: chain, caller: chain, store: memoryStorage(), evidence: chain.evidence, shareAnswer: async (_id, a) => (shared.push(a), true) });
    chain.game = waitingDuel();
    chain.inviteKey = toHex(ed25519.getPublicKey(fromHex(INVITE)));
    const cells = placeFleet(seededRng(7));
    await session.join(9, INVITE, cells);
    const g = chain.game as GameView;
    const water = cells.indexOf(0);
    g.turn = ME;
    g.pending_index = water;
    g.shots = 1;
    chain.history.push({ n: 0, by: FRIEND, index: water, result: "Pending", block: 2, source: "Player" });
    await session.tick();
    await session.tick();
    expect(shared).toHaveLength(1);
    const a = shared[0]!;
    expect(a.idx).toBe(water);
    expect(a.cell).toBe(0);
    expect(toHex(rootFromProof(a.idx, a.cell, fromHex(a.salt), a.proof.map(fromHex)))).toBe(g.root_b);
  });

  it("refuses a link without its secret before sending anything", async () => {
    const { chain, session } = setup();
    expect(await session.join(9, "", placeFleet(seededRng(7)))).toBe(false);
    expect(chain.calls).toEqual([]);
    expect(session.snapshot.error).toMatch(/incomplete/);
  });

  it("claims the win when the other captain goes quiet", async () => {
    let t = 0;
    const chain = new FakeRealm();
    const session = new GameSession({ accountId: ME, viewer: chain, caller: chain, store: memoryStorage(), evidence: chain.evidence, now: () => t });
    await session.startDuel(placeFleet(seededRng(7)));
    const g = chain.game as GameView;
    g.b = FRIEND;
    g.status = "Playing";
    g.root_b = "ff";
    g.turn = FRIEND;
    await session.tick();
    expect(chain.claims).toBe(0);
    t += 151_000;
    await session.tick();
    expect(chain.claims).toBe(1);
  });
});

describe("a battle that lands while the network times out", () => {
  it("is picked up instead of opening a second one", async () => {
    const { chain, session } = setup();
    chain.landButTimeOut = true;
    const ok = await session.start(placeFleet(seededRng(7)));
    expect(ok).toBe(true);
    expect(session.snapshot.gameId).toBe(chain.game?.id);
    expect(session.snapshot.error).toBeNull();
    expect(chain.calls.filter((c) => c === "challenge")).toHaveLength(1);
    expect(await session.start(placeFleet(seededRng(8)))).toBe(false);
  });

  it("does not adopt someone else's open battle", async () => {
    const { chain, session } = setup();
    chain.failNext = "request timed out";
    expect(await session.start(placeFleet(seededRng(7)))).toBe(false);
    expect(session.snapshot.gameId).toBeNull();
  });
});

describe("fuel", () => {
  it("asks the harbour for fuel before a battle and after an out-of-fuel refusal, at most once a minute", async () => {
    let t = 0;
    const chain = new FakeRealm();
    let refuels = 0;
    const session = new GameSession({ accountId: ME, viewer: chain, caller: chain, store: memoryStorage(), evidence: chain.evidence, refuel: async () => (refuels++, true), now: () => t });
    await session.start(placeFleet(seededRng(7)));
    expect(refuels).toBe(1);
    t += 61_000;
    chain.failNext = `insufficient funds error: ${ME} has 10ugnot`;
    await session.fire(0);
    expect(refuels).toBe(2);
    expect(session.snapshot.error).toMatch(/took on fuel/);
    chain.failNext = "insufficient coins";
    await session.fire(1);
    expect(refuels).toBe(2);
  });
});

describe("rewards after a battle", () => {
  it("survive a reload between the start and the end of the battle", async () => {
    const { chain, store, session } = setup();
    await session.start(placeFleet(seededRng(7)));
    const fresh = new GameSession({ accountId: ME, viewer: chain, caller: chain, store, evidence: chain.evidence });
    await fresh.tick();
    chain.gold = "90";
    chain.xp = 120;
    await fresh.resign();
    await fresh.tick();
    expect(fresh.snapshot.step).toEqual({ kind: "done" });
    expect(fresh.snapshot.rewards).toEqual({ gold: -10n, xp: 120, rankFrom: "Ensign", rankTo: "Lieutenant" });
    expect(store.get(`nauarch.baseline.${ME}.4`)).toBeNull();
  });
});

describe("rewards", () => {
  const cap = (gold: string, xp: number, rank: string) => ({
    player: { account_id: ME, nickname: null, display_name: "x", gold, games_vs_nauarch: 0, wins: 0, losses: 0, last_result: null, fav_zone: null, flagship: ME, ladder: 0 },
    ship: { token_id: ME, owner_id: ME, captain: ME, class: "c", rank, xp, next_rank_xp: null, wins: 0, losses: 0, sunk: 0, frozen: false },
  });

  it("reports gold, xp and a promotion between two snapshots", () => {
    expect(rewardsBetween(cap("90", 40, "Ensign"), cap("115", 190, "Lieutenant"))).toEqual({ gold: 25n, xp: 150, rankFrom: "Ensign", rankTo: "Lieutenant" });
    expect(rewardsBetween(cap("100", 0, "Ensign"), cap("90", 30, "Ensign"))).toEqual({ gold: -10n, xp: 30, rankFrom: null, rankTo: null });
  });
});
