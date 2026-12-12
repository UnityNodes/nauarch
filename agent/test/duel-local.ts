import { readFileSync } from "node:fs";
import { aim, parseMarks } from "../src/aim.js";
import { cellsText, cryptoRng, newBoard, proofHex, rootHex, saltHex, saltsHex } from "../src/board.js";
import { Chain, PLAYING, REVEALING } from "../src/chain.js";

const rpc = process.env.GNO_RPC_URL ?? "http://127.0.0.1:26697";
const realm = process.env.NAUARCH_REALM as string;
const MINUTES = Number(process.env.DUEL_MINUTES ?? 15);
const WILD = process.env.DUEL_AIM === "wild";

interface View {
  status: number;
  shooter: number;
  pending: number;
  winner: number;
}

async function view(chain: Chain, id: number): Promise<View> {
  const raw = await chain.eval(`BattleView(${id})`).catch(() => "");
  if (raw) {
    const [status, shooter, pending, winner] = raw.split(" ").map(Number) as [number, number, number, number];
    return { status, shooter, pending, winner };
  }
  throw new Error("cannot read battle");
}

async function main(): Promise<void> {
  const chain = await Chain.connect({ rpc, realm, mnemonic: readFileSync(process.env.CAPTAIN_MNEMONIC_FILE as string, "utf8").trim(), gasWanted: 60_000_000, revealGasWanted: 150_000_000, maxDepositUgnot: 20_000_000 });
  const board = newBoard(cryptoRng());
  await chain.call("ChallengeNauarch", [rootHex(board), process.env.DUEL_TIER ?? "0"]);
  const id = Number(await chain.eval("nextID"));
  console.log(`captain ${chain.address} challenged the Nauarch, battle ${id}`);
  const rng = cryptoRng();
  const until = Date.now() + MINUTES * 60_000;
  let shots = 0;
  let revealed = false;
  while (Date.now() < until) {
    const v = await view(chain, id);
    if (v.status === PLAYING && v.shooter === 1 && v.pending !== -1) {
      const cell = v.pending;
      const hit = board.cells[cell] === 1;
      let next = -1;
      if (!hit) next = aim(parseMarks(await chain.eval(`Marks(${id}, 1)`)), new Array(100).fill(0), rng).choices[0] as number;
      await chain.call("Answer", [String(id), String(cell), String(hit), saltHex(board, cell), proofHex(board, cell), String(next)]);
      shots++;
      continue;
    }
    if (v.status === PLAYING && v.shooter === 0 && v.pending === -1) {
      const marks = parseMarks(await chain.eval(`Marks(${id}, 1)`));
      const open = marks.flatMap((m, i) => (m === 0 ? [i] : []));
      const cell = WILD ? (open[Math.floor(rng() * open.length)] as number) : (aim(marks, new Array(100).fill(0), rng).choices[0] as number);
      await chain.call("Fire", [String(id), String(cell)]);
      shots++;
      continue;
    }
    if (v.status === REVEALING && !revealed) {
      await chain.call("Reveal", [String(id), cellsText(board), saltsHex(board)]);
      revealed = true;
      console.log(`captain revealed, winner seat ${v.winner}`);
      continue;
    }
    if (v.status === 3) {
      if (!revealed) await chain.call("Reveal", [String(id), cellsText(board), saltsHex(board)]).catch(() => undefined);
      console.log(`battle over after ~${shots} captain moves, winner seat ${v.winner}`);
      console.log(await chain.eval("Heat()"));
      return;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error("battle did not finish in time");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
