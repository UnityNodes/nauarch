import { HIT, parseMarks, sunkShips } from "./aim.js";
import { chooseShot, hideWeight, hidesWithIntel, TOP_TIER, type Intel } from "./brain.js";
import { cellsText, cryptoRng, fleetShips, newBoard, proofHex, rootHex, saltHex, saltsHex, type Board, type Rng } from "./board.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { FINISHED, FLEET_SUNK, PLAYING, REVEALING, WAITING, parseJobs, type Job, type Seat } from "./chain.js";
import type { Journal } from "./journal.js";
import type { BoardStore } from "./store.js";
import type { Moment, Voice } from "./voice.js";

const ME = 1;
const RETRY_BASE_MS = 2_000;
const RETRY_MAX_MS = 300_000;
const END_MOMENTS: ReadonlySet<string> = new Set(["won", "lost", "won-other", "lost-other"]);
const CAPTAIN = 0;
const NO_CELL = -1;
const RANKS = ["Ensign", "Lieutenant", "Captain", "Commodore", "Admiral"];
const EMPTY_MAP: readonly number[] = new Array<number>(100).fill(0);

interface Admiralty {
  readonly heat: number[];
  readonly boards_counted: number;
  readonly shots?: number[];
  readonly shot_boards?: number;
}

interface Habits {
  readonly hide: number[];
  readonly opens: number[];
  readonly boards: number;
  readonly openings: number;
}

interface Briefing {
  readonly intel: Intel;
  readonly shots: readonly number[];
  readonly shotBoards: number;
  readonly habits: Habits | null;
}

export interface Log {
  (message: string): void;
}

export class Admiral {
  readonly #chain: Seat;
  readonly #store: BoardStore;
  readonly #voice: Voice;
  readonly #log: Log;
  readonly #rng: Rng;
  readonly #spoken = new Set<string>();
  readonly #awaiting = new Set<number>();
  readonly #boardless = new Set<number>();
  readonly #tiers = new Map<number, number>();
  readonly #journal: Journal | null;
  readonly #now: () => number;
  readonly #failing = new Map<string, { readonly fails: number; readonly until: number }>();

  constructor(chain: Seat, store: BoardStore, voice: Voice, log: Log, rng: Rng = cryptoRng(), journal: Journal | null = null, now: () => number = Date.now) {
    this.#chain = chain;
    this.#store = store;
    this.#voice = voice;
    this.#log = log;
    this.#rng = rng;
    this.#journal = journal;
    this.#now = now;
  }

  async tick(): Promise<number> {
    await this.#farewellsDue();
    const jobs = parseJobs(await this.#chain.eval("NauarchJobs()"));
    if (!jobs.length) return 0;
    const height = await this.#chain.height();
    let acted = 0;
    const live = new Set<string>();
    for (const job of jobs) {
      const key = `${job.id}:${job.status}:${job.shooter}:${job.pending}`;
      live.add(key);
      const failing = this.#failing.get(key);
      if (failing && this.#now() < failing.until) continue;
      try {
        if (await this.#handle(job, height)) acted++;
        this.#failing.delete(key);
      } catch (err) {
        const fails = (failing?.fails ?? 0) + 1;
        const wait = Math.min(RETRY_BASE_MS * 2 ** (fails - 1), RETRY_MAX_MS);
        this.#failing.set(key, { fails, until: this.#now() + wait });
        this.#log(`battle ${job.id}: ${err instanceof Error ? err.message : String(err)} (retry in ${Math.round(wait / 1000)}s)`);
      }
    }
    for (const key of this.#failing.keys()) if (!live.has(key)) this.#failing.delete(key);
    return acted;
  }

  async #heat(): Promise<{ readonly boards: number; readonly heat: number[] }> {
    const parts = (await this.#chain.eval("Heat()")).split(",").map(Number);
    return { boards: parts[0] ?? 0, heat: parts.slice(1) };
  }

  async #marks(id: number, seat: number): Promise<number[]> {
    return parseMarks(await this.#chain.eval(`Marks(${id}, ${seat})`));
  }

  async #view<T>(expression: string): Promise<T | null> {
    try {
      return JSON.parse(await this.#chain.eval(expression)) as T | null;
    } catch {
      return null;
    }
  }

  async #tier(id: number): Promise<number> {
    const known = this.#tiers.get(id);
    if (known !== undefined) return known;
    const game = await this.#view<{ readonly tier?: number }>(`GameJSON(${id})`);
    const tier = typeof game?.tier === "number" && Number.isInteger(game.tier) && game.tier >= 0 ? Math.min(game.tier, TOP_TIER) : TOP_TIER;
    this.#tiers.set(id, tier);
    return tier;
  }

  async #briefing(id: number): Promise<Briefing> {
    const [game, tier] = await Promise.all([this.#view<{ readonly a?: string }>(`GameJSON(${id})`), this.#tier(id)]);
    const captain = typeof game?.a === "string" && /^g1[0-9a-z]{38}$/.test(game.a) ? game.a : null;
    const [admiralty, habits, player] = await Promise.all([
      this.#view<Admiralty>("AdmiraltyJSON()"),
      captain ? this.#view<Habits>(`ProfileJSON(address("${captain}"))`) : Promise.resolve(null),
      captain ? this.#view<{ readonly rank?: string }>(`PlayerJSON(address("${captain}"))`) : Promise.resolve(null),
    ]);
    const rank = Math.max(0, RANKS.indexOf(player?.rank ?? ""));
    return {
      intel: { heat: admiralty?.heat ?? EMPTY_MAP, boards: admiralty?.boards_counted ?? 0, profile: habits ? { hide: habits.hide, boards: habits.boards } : null, rank, tier },
      shots: admiralty?.shots ?? EMPTY_MAP,
      shotBoards: admiralty?.shot_boards ?? 0,
      habits,
    };
  }

  async #target(id: number): Promise<number> {
    const [marks, { intel }] = await Promise.all([this.#marks(id, CAPTAIN), this.#briefing(id)]);
    const shot = chooseShot(marks, intel, this.#rng);
    this.#journal?.aimed(id, { cell: shot.cell, plan: shot.plan, share: shot.share, at: Date.now() });
    this.#log(`battle ${id}: ${shot.plan}${shot.share ? ` ${Math.round(shot.share * 100)}%` : ""} → cell ${shot.cell}`);
    return shot.cell;
  }

  async #say(id: number, moment: Moment, cell: number | null, key: string): Promise<void> {
    if (this.#spoken.has(key)) return;
    this.#spoken.add(key);
    const [mine, theirs, { boards }, tier] = await Promise.all([this.#marks(id, ME), this.#marks(id, CAPTAIN), this.#heat(), this.#tier(id)]);
    const { text: line, source } = await this.#voice.line({
      battle: id,
      moment,
      cell,
      hitsGiven: theirs.filter((m) => m === HIT).length,
      hitsTaken: mine.filter((m) => m === HIT).length,
      boards,
      tier,
    });
    const tx = await this.#chain.call("Speak", [String(id), line]);
    this.#journal?.spoke(id, { kind: moment, line, source, tx, at: Date.now() });
  }

  #board(id: number): Board {
    const board = this.#store.load(id);
    if (!board) throw new Error("no sealed board on record for this battle");
    return board;
  }

  async #handle(job: Job, height: number): Promise<boolean> {
    switch (job.status) {
      case WAITING:
        return this.#join(job.id);
      case PLAYING:
        return this.#play(job, height);
      case REVEALING:
        return this.#reveal(job, height);
      case FINISHED:
        return this.#close(job);
      default:
        return false;
    }
  }

  async #join(id: number): Promise<boolean> {
    const saved = this.#store.load(id);
    const plan = saved ? null : await this.#briefing(id);
    const board = saved ?? newBoard(this.#rng, plan && hidesWithIntel(plan.intel.tier) ? hideWeight(plan.shots, plan.shotBoards, plan.habits?.opens ?? null, plan.habits?.openings ?? 0) : undefined);
    this.#store.save(id, board);
    await this.#chain.call("JoinBattle", [String(id), rootHex(board), ""]);
    this.#journal?.sealed(id, rootHex(board));
    this.#log(`battle ${id}: joined`);
    await this.#say(id, "challenge", null, `${id}:challenge`);
    return true;
  }

  async #play(job: Job, height: number): Promise<boolean> {
    const id = job.id;
    const answering = job.pending !== NO_CELL && job.shooter === CAPTAIN;
    const firing = job.pending === NO_CELL && job.shooter === ME;
    if (answering) {
      const board = this.#board(id);
      const cell = job.pending;
      const hit = board.cells[cell] === 1;
      const next = hit ? NO_CELL : await this.#target(id);
      const proof = proofHex(board, cell);
      const tx = await this.#chain.call("Answer", [String(id), String(cell), String(hit), saltHex(board, cell), proof, String(next)]);
      this.#journal?.answered(id, { idx: cell, cell: hit ? 1 : 0, salt: saltHex(board, cell), proof: proof.match(/.{64}/g) ?? [], tx });
      this.#log(`battle ${id}: answered ${cell} ${hit ? "hit" : "miss"}${next === NO_CELL ? "" : `, fired ${next}`}`);
      if (hit) await this.#afterTaken(id, cell);
      return true;
    }
    if (firing) {
      const cell = await this.#target(id);
      await this.#chain.call("Fire", [String(id), String(cell)]);
      return true;
    }
    if (height > job.deadline) {
      await this.#chain.call("ClaimTimeout", [String(id)]);
      this.#log(`battle ${id}: captain ran out of time`);
      return true;
    }
    await this.#afterGiven(id);
    return false;
  }

  async #afterTaken(id: number, cell: number): Promise<void> {
    const mine = await this.#marks(id, ME);
    const sunk = fleetShips(this.#board(id).cells).filter((ship) => ship.every((c) => mine[c] === HIT));
    for (const ship of sunk) this.#journal?.sank(id, ship);
    const lost = sunk.length;
    if (lost === 0) return;
    await this.#say(id, "lost-ship", cell, `${id}:lost:${lost}`).catch(() => undefined);
  }

  async #afterGiven(id: number): Promise<void> {
    const theirs = await this.#marks(id, CAPTAIN);
    const sunk = sunkShips(theirs).sunk.length;
    if (sunk > 0) await this.#say(id, "sank", null, `${id}:sank:${sunk}`).catch(() => undefined);
  }

  async #reveal(job: Job, height: number): Promise<boolean> {
    const id = job.id;
    if (job.winner !== ME && height > job.deadline) {
      await this.#chain.call("ClaimTimeout", [String(id)]);
      this.#log(`battle ${id}: captain never revealed, the win flips`);
      return true;
    }
    if (job.revealed) return false;
    if (job.winner === ME) await this.#farewell(id, true, job.reason === FLEET_SUNK);
    if (!(await this.#open(id))) return false;
    if (job.winner !== ME) this.#awaiting.add(id);
    this.#log(`battle ${id}: fleet revealed${job.winner === ME ? ", the win is his" : " while the captain's reveal decides"}`);
    return true;
  }

  async #close(job: Job): Promise<boolean> {
    const id = job.id;
    if (job.scored) await this.#farewell(id, job.winner === ME, job.reason === FLEET_SUNK);
    if (job.revealed || !(await this.#open(id))) return false;
    this.#log(`battle ${id}: over, fleet revealed`);
    return true;
  }

  async #farewell(id: number, won: boolean, sunk: boolean): Promise<void> {
    if (this.#journal?.get(id)?.lines.some((l) => END_MOMENTS.has(l.kind))) return;
    await this.#say(id, won ? (sunk ? "won" : "won-other") : sunk ? "lost" : "lost-other", null, `${id}:end`).catch(() => undefined);
  }

  async #farewellsDue(): Promise<void> {
    for (const id of [...this.#awaiting]) {
      const game = await this.#view<{ readonly status?: string; readonly scored?: boolean; readonly winner?: string | null; readonly finish_reason?: string | null }>(`GameJSON(${id})`);
      if (game?.status !== "Finished") continue;
      this.#awaiting.delete(id);
      if (game.scored) await this.#farewell(id, game.winner === this.#chain.address, game.finish_reason === "FleetSunk");
    }
  }

  async #open(id: number): Promise<boolean> {
    if (!this.#store.has(id)) {
      if (!this.#boardless.has(id)) this.#log(`battle ${id}: no sealed board on record, cannot reveal`);
      this.#boardless.add(id);
      return false;
    }
    const board = this.#board(id);
    const tx = await this.#chain.call("Reveal", [String(id), cellsText(board), saltsHex(board)]);
    this.#journal?.revealed(id, { cells: cellsText(board), salts: board.salts.map((s) => bytesToHex(s)), tx });
    return true;
  }
}
