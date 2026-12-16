import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { cryptoRng, newBoard, proofHex, rootHex, saltHex } from "../src/board.js";
import { chatPayload, ownerOfKey } from "../src/chat.js";
import { Harbour, ipv6Prefix, type Faucet } from "../src/harbour.js";
import { Journal } from "../src/journal.js";
import { BoardStore } from "../src/store.js";

const NAUARCH = "g1nauarch0000000000000000000000000000000";

function game(over: Record<string, unknown>): Record<string, unknown> {
  return { id: 1, mode: "VsNauarch", a: "", b: NAUARCH, root_a: null, root_b: null, status: "Playing", turn: NAUARCH, pending_index: null, ...over };
}

async function harbour(games: Map<number, Record<string, unknown>>, opts: { faucet?: Faucet | null; captains?: unknown[] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "harbour-"));
  const boards = new BoardStore(join(dir, "boards"));
  const journal = new Journal(join(dir, "evidence"));
  const realm = {
    async eval(expr: string): Promise<string> {
      const g = /^GameJSON\((\d+)\)$/.exec(expr);
      if (g) return JSON.stringify(games.get(Number(g[1])) ?? null);
      if (expr.startsWith("Marks(")) return "0".repeat(100);
      if (expr.startsWith("CaptainsJSON(")) return JSON.stringify({ total: opts.captains?.length ?? 0, captains: opts.captains ?? [] });
      if (expr === "TreasuryJSON()") return JSON.stringify({ account: NAUARCH, balance: "1000", entry: "10", bounty: "25", threshold: "500" });
      if (expr === "AdmiraltyJSON()") return JSON.stringify({ heat: Array(100).fill(0), boards_counted: 0, day: 0 });
      throw new Error(`unexpected ${expr}`);
    },
  };
  const h = new Harbour({
    realm, journal, boards, faucet: opts.faucet ?? null, grantUgnot: 5_000_000, minUgnot: 1_000_000,
    guestsPerIpHour: 2, guestsPerIpDay: 3, guestsPerDay: 10, origins: ["http://localhost:5173"], trustProxy: false, now: Date.now, log: () => undefined,
  });
  const server = h.server();
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, boards, journal, close: () => new Promise<void>((r) => server.close(() => r())) };
}

function addr(n: number): string {
  return ownerOfKey(bytesToHex(secp256k1.getPublicKey(Uint8Array.from({ length: 32 }, (_, i) => (i === 31 ? n : 1)), true)));
}

test("a captain gets fuel only when low, and the per-address limit holds", async () => {
  const balances = new Map<string, number>();
  const sent: string[] = [];
  const faucet: Faucet = { balance: async (a) => balances.get(a) ?? 0, send: async (a, u) => (sent.push(a), balances.set(a, u), "tx1") };
  const h = await harbour(new Map(), { faucet });
  const post = (address: string) => fetch(`${h.base}/api/guest`, { method: "POST", body: JSON.stringify({ address }) });
  const first = await post(addr(1));
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), { address: addr(1), refueled: true, tx: "tx1" });
  assert.deepEqual(await (await post(addr(1))).json(), { address: addr(1), refueled: false });
  balances.set(addr(1), 0);
  assert.equal((await post(addr(1))).status, 200);
  assert.equal((await post(addr(2))).status, 429);
  assert.equal((await post("not-an-address")).status, 400);
  assert.deepEqual(sent, [addr(1), addr(1)]);
  await h.close();
});

test("a refusal for too many new captains does not use up the ship's own refuels", async () => {
  const faucet: Faucet = { balance: async () => 0, send: async () => "tx" };
  const h = await harbour(new Map(), { faucet });
  const post = (address: string) => fetch(`${h.base}/api/guest`, { method: "POST", body: JSON.stringify({ address }) });
  assert.equal((await post(addr(11))).status, 200);
  assert.equal((await post(addr(12))).status, 200);
  for (let i = 0; i < 6; i++) {
    const res = await post(addr(13));
    assert.equal(res.status, 429);
    assert.match(((await res.json()) as { error: string }).error, /too many fuel requests/);
  }
  await h.close();
});

test("quick answers come from the Nauarch's board only for the pending shot", async () => {
  const board = newBoard(cryptoRng());
  const games = new Map([[1, game({ root_b: rootHex(board), pending_index: 7 })]]);
  const h = await harbour(games);
  h.boards.save(1, board);
  const ok = await fetch(`${h.base}/api/game/1/answer/7`);
  const body = (await ok.json()) as { cell: number; salt: string; proof: string[] };
  assert.equal(body.cell, board.cells[7]);
  assert.equal(body.salt, saltHex(board, 7));
  assert.equal(body.proof.join(""), proofHex(board, 7));
  assert.equal((await fetch(`${h.base}/api/game/1/answer/8`)).status, 204);
  await h.close();
});

test("a shared duel answer must prove itself against the sealed root", async () => {
  const board = newBoard(cryptoRng());
  const a = addr(4);
  const games = new Map([[2, game({ id: 2, mode: "PvP", a, b: addr(5), root_a: rootHex(board), turn: a, pending_index: 3 })]]);
  const h = await harbour(games);
  const share = (cell: number) =>
    fetch(`${h.base}/api/game/2/answer`, { method: "POST", body: JSON.stringify({ idx: 3, cell, salt: saltHex(board, 3), proof: proofHex(board, 3).match(/.{64}/g) }) });
  assert.equal((await share(1 - (board.cells[3] as number))).status, 403);
  assert.equal((await share(board.cells[3] as number)).status, 200);
  const back = (await (await fetch(`${h.base}/api/game/2/answer/3`)).json()) as { cell: number };
  assert.equal(back.cell, board.cells[3]);
  await h.close();
});

test("duel chat accepts only signed messages from the two captains", async () => {
  const secret = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
  const publicKey = bytesToHex(secp256k1.getPublicKey(secret, true));
  const me = ownerOfKey(publicKey);
  const games = new Map([[3, game({ id: 3, mode: "PvP", a: me, b: addr(6) })]]);
  const h = await harbour(games);
  const signedAt = Date.now();
  const say = (account: string, text: string) =>
    fetch(`${h.base}/api/duel/3/chat`, {
      method: "POST",
      body: JSON.stringify({ account, publicKey, signedAt, text, signature: bytesToHex(secp256k1.sign(chatPayload("say", 3, account, signedAt, text), secret)) }),
    });
  assert.equal((await say(me, "ahoy")).status, 200);
  assert.equal((await say(addr(6), "ahoy")).status, 403);
  const readAt = Date.now();
  const q = new URLSearchParams({ account: me, publicKey, signedAt: String(readAt), signature: bytesToHex(secp256k1.sign(chatPayload("read", 3, me, readAt), secret)), after: "0" });
  const read = (await (await fetch(`${h.base}/api/duel/3/chat?${q}`)).json()) as { messages: { text: string }[] };
  assert.deepEqual(read.messages.map((m) => m.text), ["ahoy"]);
  await h.close();
});

test("the leaderboard ranks captains by XP and keeps the Nauarch apart", async () => {
  const row = (account: string, xp: number, nauarch = false) => ({ account, name: account.slice(0, 8), rank: "Ensign", class: "Cutter", xp, wins: 0, losses: 0, battles: 0, gold: "100", nauarch });
  const h = await harbour(new Map(), { captains: [row(addr(7), 50), row(NAUARCH, 999, true), row(addr(8), 300)] });
  const board = (await (await fetch(`${h.base}/api/leaderboard`)).json()) as { captains: { account: string }[]; total: number };
  assert.deepEqual(board.captains.map((c) => c.account), [addr(8), addr(7)]);
  assert.equal(board.total, 2);
  await h.close();
});

test("a captain below the top of the board learns their true place", async () => {
  const row = (account: string, xp: number) => ({ account, name: account.slice(0, 8), rank: "Ensign", class: "Cutter", xp, wins: 0, losses: 0, battles: 0, gold: "100", nauarch: false });
  const rows = Array.from({ length: 25 }, (_, i) => row(addr(i + 1), 1000 - i));
  const h = await harbour(new Map(), { captains: rows });
  const me = addr(24);
  const board = (await (await fetch(`${h.base}/api/leaderboard?me=${me}`)).json()) as { captains: { account: string; place: number }[] };
  assert.equal(board.captains.at(-1)?.account, me);
  assert.equal(board.captains.at(-1)?.place, 24);
  assert.equal(board.captains[0]?.place, 1);
  await h.close();
});

test("proofs reveal the Nauarch's fleet only once the battle is decided", async () => {
  const board = newBoard(cryptoRng());
  const games = new Map([[4, game({ id: 4, root_b: rootHex(board) })]]);
  const h = await harbour(games);
  h.journal.revealed(4, { cells: board.cells.join(""), salts: board.salts.map((s) => bytesToHex(s)), tx: null });
  const live = (await (await fetch(`${h.base}/api/game/4/proofs`)).json()) as { nauarch: { reveal: unknown; root: string } };
  assert.equal(live.nauarch.reveal, null);
  assert.equal(live.nauarch.root, rootHex(board));
  games.set(4, game({ id: 4, root_b: rootHex(board), status: "Finished" }));
  await new Promise((r) => setTimeout(r, 1600));
  const done = (await (await fetch(`${h.base}/api/game/4/proofs`)).json()) as { nauarch: { reveal: { cells: string } | null } };
  assert.equal(done.nauarch.reveal?.cells, board.cells.join(""));
  await h.close();
});

test("IPv6 guests are counted per /64 however the address is written", () => {
  assert.equal(ipv6Prefix("2001:db8::1"), "2001:db8:0:0");
  assert.equal(ipv6Prefix("2001:db8::2"), ipv6Prefix("2001:db8:0:0:ffff::9"));
  assert.equal(ipv6Prefix("2001:0db8:00ab:0001:aaaa:bbbb:cccc:dddd"), "2001:db8:ab:1");
  assert.equal(ipv6Prefix("::1"), "0:0:0:0");
  assert.equal(ipv6Prefix("fe80::1%eth0"), "fe80:0:0:0");
});
