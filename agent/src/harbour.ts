import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { HIT, parseMarks } from "./aim.js";
import { fleetShips, proofHex, saltHex, verifyAnswer } from "./board.js";
import { ChatBook, chatPayload, cleanText, verifyChat } from "./chat.js";
import type { Evidence, Journal } from "./journal.js";
import { Limiter } from "./limiter.js";
import type { BoardStore } from "./store.js";

export interface RealmReader {
  eval(expression: string): Promise<string>;
}

export interface Faucet {
  balance(address: string): Promise<number>;
  send(address: string, ugnot: number): Promise<string>;
}

export interface HarbourOptions {
  readonly realm: RealmReader;
  readonly journal: Journal;
  readonly boards: BoardStore;
  readonly faucet: Faucet | null;
  readonly grantUgnot: number;
  readonly minUgnot: number;
  readonly guestsPerIpHour: number;
  readonly guestsPerIpDay: number;
  readonly guestsPerDay: number;
  readonly origins: readonly string[];
  readonly trustProxy: boolean;
  readonly now: () => number;
  readonly log: (message: string) => void;
}

interface Game {
  readonly id: number;
  readonly mode: string;
  readonly a: string;
  readonly b: string;
  readonly root_a: string | null;
  readonly root_b: string | null;
  readonly status: string;
  readonly turn: string;
  readonly pending_index: number | null;
}

interface CaptainRow {
  readonly account: string;
  readonly name: string;
  readonly rank: string;
  readonly class: string;
  readonly xp: number;
  readonly wins: number;
  readonly losses: number;
  readonly battles: number;
  readonly gold: string;
  readonly nauarch: boolean;
}

interface Shared {
  readonly idx: number;
  readonly cell: number;
  readonly salt: string;
  readonly proof: readonly string[];
  readonly sunk: readonly number[] | null;
}

const ADDRESS = /^g1[02-9ac-hj-np-z]{38}$/;
const MAX_BODY = 16 * 1024;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const PER_MINUTE = 240;
const QUICK_WAIT_MS = 3000;
const QUICK_STEP_MS = 200;
const GAME_TTL_MS = 1500;
const BOARD_TTL_MS = 30_000;
const BOARD_PAGE = 50;
const BOARD_TOP = 20;
const TREASURY_EVERY_MS = 10 * 60_000;
const TREASURY_KEEP = 144;
const SHARED_MAX = 5000;
const REFUELS_PER_HOUR = 4;

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function send(res: ServerResponse, status: number, body: unknown): void {
  const text = body === null ? "" : JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(text);
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, "request is too large");
    chunks.push(chunk as Buffer);
  }
  try {
    const v = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as unknown;
    if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error("not an object");
    return v as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "request body must be a JSON object");
  }
}

function clientIp(req: IncomingMessage, trustProxy: boolean): string {
  const forwarded = trustProxy ? String(req.headers["x-forwarded-for"] ?? "").split(",")[0]?.trim() : "";
  const ip = forwarded || req.socket.remoteAddress || "unknown";
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4) return v4[1] as string;
  if (!ip.includes(":")) return ip;
  return ipv6Prefix(ip);
}

export function ipv6Prefix(ip: string): string {
  const bare = ip.replace(/%.*$/, "").toLowerCase();
  const [head = "", tail] = bare.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const fill = tail === undefined ? [] : Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0");
  const groups = [...left, ...fill, ...right];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return bare;
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}

function gameId(raw: string | undefined): number {
  if (!raw || !/^\d{1,9}$/.test(raw) || Number(raw) < 1) throw new HttpError(400, "bad battle id");
  return Number(raw);
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export class Harbour {
  readonly #o: HarbourOptions;
  readonly #limiter: Limiter;
  readonly #grants: Limiter;
  readonly #chat = new ChatBook();
  readonly #shared = new Map<string, Shared>();
  readonly #games = new Map<number, { game: Game | null; at: number }>();
  #board: { rows: CaptainRow[]; total: number; at: number } | null = null;
  #treasury: { at: number; block: number; data: unknown }[] = [];
  #daily: { at: number; block: number; data: unknown }[] = [];

  constructor(o: HarbourOptions) {
    this.#o = o;
    this.#limiter = new Limiter(o.now);
    this.#grants = new Limiter(o.now);
  }

  server(): Server {
    return createServer((req, res) => void this.#serve(req, res));
  }

  async #serve(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const origin = String(req.headers.origin ?? "");
    if (origin && this.#o.origins.includes(origin)) {
      res.setHeader("access-control-allow-origin", origin);
      res.setHeader("vary", "origin");
      res.setHeader("access-control-allow-headers", "content-type");
      res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    const ip = clientIp(req, this.#o.trustProxy);
    try {
      if (!this.#limiter.take(`req:${ip}`, PER_MINUTE, 60_000)) throw new HttpError(429, "slow down");
      const url = new URL(req.url ?? "/", "http://harbour");
      const out = await this.#route(req, url, ip);
      send(res, out.status, out.body);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (status >= 500) this.#o.log(`harbour ${req.method} ${req.url}: ${err instanceof Error ? err.message : String(err)}`);
      const upstream = status >= 500 && /\b50[234]\b|timed? ?out|ECONN|fetch failed|socket/i.test(err instanceof Error ? err.message : String(err));
      send(res, upstream ? 503 : status, { error: upstream ? "gno.land is not answering right now, try again in a minute" : status >= 500 ? "the harbour hit a squall, try again" : (err as Error).message });
    }
  }

  async #route(req: IncomingMessage, url: URL, ip: string): Promise<{ status: number; body: unknown }> {
    const parts = url.pathname.split("/").filter(Boolean);
    const [api, area, id, what, idx] = parts;
    if (api !== "api") throw new HttpError(404, "no such page");
    const method = req.method ?? "GET";
    if (area === "health" && method === "GET") return { status: 200, body: { ok: true } };
    if (area === "guest" && method === "POST") return this.#guest(await readBody(req), ip);
    if (area === "treasury" && method === "GET") return { status: 200, body: await this.#treasuryView() };
    if (area === "admiralty" && method === "GET") return { status: 200, body: await this.#admiraltyView() };
    if (area === "leaderboard" && method === "GET") return { status: 200, body: await this.#leaderboard(url.searchParams.get("me")) };
    if (area === "game" && what === "proofs" && method === "GET" && parts.length === 4) return this.#proofs(gameId(id));
    if (area === "game" && what === "answer" && method === "GET" && parts.length === 5) return this.#quick(gameId(id), idx, url.searchParams.get("wait") === "1");
    if (area === "game" && what === "answer" && method === "POST" && parts.length === 4) return this.#share(gameId(id), await readBody(req));
    if (area === "duel" && what === "chat" && parts.length === 4) {
      if (method === "POST") return this.#say(gameId(id), await readBody(req));
      if (method === "GET") return this.#read(gameId(id), url.searchParams);
    }
    throw new HttpError(404, "no such page");
  }

  async #json<T>(expression: string): Promise<T> {
    return JSON.parse(await this.#o.realm.eval(expression)) as T;
  }

  async #game(id: number, fresh = false): Promise<Game | null> {
    const hit = this.#games.get(id);
    if (!fresh && hit && this.#o.now() - hit.at < GAME_TTL_MS) return hit.game;
    const game = await this.#json<Game | null>(`GameJSON(${id})`);
    if (this.#games.size > SHARED_MAX) this.#games.delete(this.#games.keys().next().value as number);
    this.#games.set(id, { game, at: this.#o.now() });
    return game;
  }

  async #guest(body: Record<string, unknown>, ip: string): Promise<{ status: number; body: unknown }> {
    const address = body.address;
    if (typeof address !== "string" || !ADDRESS.test(address)) throw new HttpError(400, "address must be a gno address");
    const faucet = this.#o.faucet;
    if (!faucet) throw new HttpError(503, "the harbour has no fuel to hand out right now");
    const have = await faucet.balance(address);
    if (have >= this.#o.minUgnot) return { status: 200, body: { address, refueled: false } };
    const limits: readonly (readonly [string, number, number, string])[] = [
      [`addr:${address}`, REFUELS_PER_HOUR, HOUR, "this ship was refueled recently, try again later"],
      [`ip-hour:${ip}`, this.#o.guestsPerIpHour, HOUR, "too many fuel requests from this network in the last hour, try again later"],
      [`ip-day:${ip}`, this.#o.guestsPerIpDay, DAY, "too many fuel requests from this network in the last day, try again in a few hours"],
      ["all", this.#o.guestsPerDay, DAY, "the harbour has handed out its fuel for the last day, try again in a few hours"],
    ];
    const blocked = limits.find(([key, max, window]) => !this.#grants.allows(key, max, window));
    if (blocked) throw new HttpError(429, blocked[3]);
    for (const [key, max, window] of limits) this.#grants.take(key, max, window);
    const tx = await faucet.send(address, this.#o.grantUgnot);
    this.#o.log(`harbour: fueled ${address} with ${this.#o.grantUgnot} ugnot (${tx})`);
    return { status: 200, body: { address, refueled: true, tx } };
  }

  #evidenceOf(game: Game, ev: Evidence | null): unknown {
    const over = game.status === "Finished" || game.status === "Revealing";
    const moves = (ev?.lines ?? []).map((l) => ({ kind: l.kind, source: l.source, line: l.line, tx: l.tx, at: l.at }));
    return {
      root: ev?.root ?? game.root_b,
      answers: ev?.answers ?? [],
      moves,
      reveal: over ? (ev?.reveal ?? null) : null,
      sunk: ev?.sunk ?? [],
      aims: ev?.aims ?? [],
    };
  }

  async #proofs(id: number): Promise<{ status: number; body: unknown }> {
    const game = await this.#game(id);
    if (!game || game.mode !== "VsNauarch") throw new HttpError(404, "no such battle with the Nauarch");
    return { status: 200, body: { game, nauarch: this.#evidenceOf(game, this.#o.journal.get(id)) } };
  }

  async #fromBoard(id: number, game: Game, index: number): Promise<Shared | null> {
    if (game.pending_index !== index || game.turn !== game.b || game.status !== "Playing") return null;
    const board = this.#o.boards.load(id);
    if (!board) return null;
    const cell = board.cells[index] as number;
    let sunk: number[] | null = null;
    if (cell === 1) {
      const marks = parseMarks(await this.#o.realm.eval(`Marks(${id}, 1)`));
      const ship = fleetShips(board.cells).find((s) => s.includes(index));
      sunk = ship && ship.every((c) => c === index || marks[c] === HIT) ? ship : null;
    }
    return { idx: index, cell, salt: saltHex(board, index), proof: proofHex(board, index).match(/.{64}/g) ?? [], sunk };
  }

  async #quick(id: number, raw: string | undefined, patient: boolean): Promise<{ status: number; body: unknown }> {
    if (!raw || !/^\d{1,2}$/.test(raw)) throw new HttpError(400, "bad cell");
    const index = Number(raw);
    const deadline = this.#o.now() + (patient ? QUICK_WAIT_MS : 0);
    for (;;) {
      const shared = this.#shared.get(`${id}:${index}`);
      if (shared) return { status: 200, body: shared };
      const game = await this.#game(id, true);
      if (!game) throw new HttpError(404, "no such battle");
      if (game.mode === "VsNauarch") {
        const logged = this.#o.journal.get(id)?.answers.find((a) => a.idx === index);
        if (logged) return { status: 200, body: { idx: logged.idx, cell: logged.cell, salt: logged.salt, proof: logged.proof, sunk: null } };
        const live = await this.#fromBoard(id, game, index);
        if (live) return { status: 200, body: live };
      }
      if (this.#o.now() >= deadline) return { status: 204, body: null };
      await wait(QUICK_STEP_MS);
    }
  }

  async #share(id: number, body: Record<string, unknown>): Promise<{ status: number; body: unknown }> {
    const { idx, cell, salt, proof } = body;
    if (typeof idx !== "number" || typeof cell !== "number" || typeof salt !== "string" || !Array.isArray(proof) || !proof.every((p) => typeof p === "string")) {
      throw new HttpError(400, "bad answer");
    }
    const game = await this.#game(id, true);
    if (!game || game.mode !== "PvP" || game.status !== "Playing" || game.pending_index !== idx) throw new HttpError(409, "that shot is not waiting for an answer");
    const root = game.turn === game.a ? game.root_a : game.root_b;
    if (!root || !verifyAnswer(root, idx, cell, salt, proof as string[])) throw new HttpError(403, "the proof does not match the sealed board");
    const sunk = Array.isArray(body.sunk) && body.sunk.length <= 4 && body.sunk.every((c) => Number.isInteger(c) && c >= 0 && c < 100) ? (body.sunk as number[]) : null;
    if (this.#shared.size >= SHARED_MAX) this.#shared.delete(this.#shared.keys().next().value as string);
    this.#shared.set(`${id}:${idx}`, { idx, cell, salt, proof: proof as string[], sunk: cell === 1 ? sunk : null });
    return { status: 200, body: { ok: true } };
  }

  async #duelist(id: number, account: string): Promise<void> {
    const game = await this.#game(id);
    if (!game || game.mode !== "PvP") throw new HttpError(404, "no such duel");
    if (game.a !== account && game.b !== account) throw new HttpError(403, "only the two captains can talk here");
  }

  async #say(id: number, body: Record<string, unknown>): Promise<{ status: number; body: unknown }> {
    const text = cleanText(body.text);
    const signed = verifyChat(body, chatPayload("say", id, String(body.account), Number(body.signedAt), typeof body.text === "string" ? body.text : ""), this.#o.now(), "say");
    if (text === null) throw new HttpError(400, "message must be 1-200 characters");
    if (!signed) throw new HttpError(403, "bad signature");
    await this.#duelist(id, signed);
    if (!this.#limiter.take(`chat:${signed}`, 20, 60_000)) throw new HttpError(429, "slow down");
    const n = this.#chat.add(id, signed, text, Number(body.signedAt));
    if (n === null) throw new HttpError(409, "already sent");
    return { status: 200, body: { n } };
  }

  async #read(id: number, q: URLSearchParams): Promise<{ status: number; body: unknown }> {
    const src = Object.fromEntries(q.entries()) as Record<string, unknown>;
    const signed = verifyChat(src, chatPayload("read", id, String(src.account), Number(src.signedAt)), this.#o.now(), "read");
    if (!signed) throw new HttpError(403, "bad signature");
    await this.#duelist(id, signed);
    return { status: 200, body: { messages: this.#chat.after(id, Math.max(0, Number(q.get("after")) || 0)) } };
  }

  async #captains(): Promise<{ rows: CaptainRow[]; total: number }> {
    if (this.#board && this.#o.now() - this.#board.at < BOARD_TTL_MS) return this.#board;
    const rows: CaptainRow[] = [];
    let total = 0;
    for (let offset = 0; ; offset += BOARD_PAGE) {
      const page = await this.#json<{ total: number; captains: CaptainRow[] }>(`CaptainsJSON(${offset}, ${BOARD_PAGE})`);
      total = page.total;
      rows.push(...page.captains);
      if (page.captains.length < BOARD_PAGE || offset + BOARD_PAGE >= total) break;
    }
    rows.sort((x, y) => y.xp - x.xp || y.wins - x.wins || x.account.localeCompare(y.account));
    this.#board = { rows, total, at: this.#o.now() };
    return this.#board;
  }

  async #leaderboard(me: string | null): Promise<unknown> {
    const { rows } = await this.#captains();
    const nauarch = rows.find((r) => r.nauarch);
    const ranked = rows.filter((r) => !r.nauarch);
    const top = ranked.slice(0, BOARD_TOP);
    const mine = me && ADDRESS.test(me) ? ranked.find((r) => r.account === me) : undefined;
    const list = mine && !top.includes(mine) ? [...top, mine] : top;
    return {
      captains: list.map((r) => ({ place: ranked.indexOf(r) + 1, account: r.account, name: r.name, rank: r.rank, class: r.class, xp: r.xp, wins: r.wins, losses: r.losses, battles: r.battles, gold: r.gold, seed: false })),
      nauarch: { wins: nauarch?.wins ?? 0, losses: nauarch?.losses ?? 0, battles: nauarch?.battles ?? 0 },
      total: ranked.length,
    };
  }

  async sample(block: number): Promise<void> {
    const now = this.#o.now();
    const last = this.#treasury[this.#treasury.length - 1];
    if (!last || now - last.at >= TREASURY_EVERY_MS) {
      const data = await this.#json<unknown>("TreasuryJSON()");
      this.#treasury = [...this.#treasury, { at: now, block, data }].slice(-TREASURY_KEEP);
    }
    const day = this.#daily[this.#daily.length - 1];
    if (!day || Math.floor(day.at / DAY) !== Math.floor(now / DAY)) {
      const data = await this.#json<unknown>("AdmiraltyJSON()");
      this.#daily = [...this.#daily, { at: now, block, data }].slice(-30);
    }
  }

  async #treasuryView(): Promise<unknown> {
    return { current: await this.#json<unknown>("TreasuryJSON()"), history: this.#treasury };
  }

  async #admiraltyView(): Promise<unknown> {
    return { current: await this.#json<unknown>("AdmiraltyJSON()"), days: this.#daily };
  }
}

