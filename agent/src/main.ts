import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";
import { Admiral } from "./admiral.js";
import { Gnomcp, GnomcpSeat } from "./gnomcp.js";
import { Chain, Purse } from "./chain.js";
import { Harbour } from "./harbour.js";
import { Journal } from "./journal.js";
import { BoardStore, realmDir } from "./store.js";
import { Voice } from "./voice.js";

const DEFAULT_TICK_MS = 800;
const DEFAULT_GAS = 30_000_000;
const DEFAULT_REVEAL_GAS = 120_000_000;
const DEFAULT_DEPOSIT = 5_000_000;
const DEFAULT_MODEL_TIMEOUT_MS = 8000;
const DEFAULT_GRANT_UGNOT = 5_000_000;
const DEFAULT_MIN_UGNOT = 1_000_000;
const DEFAULT_GUESTS_PER_IP_HOUR = 6;
const DEFAULT_GUESTS_PER_IP_DAY = 12;
const DEFAULT_GUESTS_PER_DAY = 500;

function required(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`${name} is required`);
  return v;
}

function optional(name: string): string | null {
  const v = process.env[name]?.trim();
  return v ? v : null;
}

function number(name: string, fallback: number): number {
  const raw = optional(name);
  if (raw === null) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${name} must be a positive number`);
  return n;
}

function log(message: string): void {
  process.stdout.write(`${new Date().toISOString()} ${message}\n`);
}

async function main(): Promise<void> {
  const chain = await Chain.connect({
    rpc: required("GNO_RPC_URL"),
    realm: required("NAUARCH_REALM"),
    mnemonic: readFileSync(required("NAUARCH_MNEMONIC_FILE"), "utf8").trim(),
    gasWanted: number("NAUARCH_GAS_WANTED", DEFAULT_GAS),
    revealGasWanted: number("NAUARCH_REVEAL_GAS_WANTED", DEFAULT_REVEAL_GAS),
    maxDepositUgnot: number("NAUARCH_MAX_DEPOSIT_UGNOT", DEFAULT_DEPOSIT),
  });
  const gnomcpProfile = optional("NAUARCH_GNOMCP_PROFILE");
  const gnomcp = gnomcpProfile
    ? await Gnomcp.open({
        bin: required("GNOMCP_BIN"),
        config: required("GNOMCP_CONFIG"),
        keysPath: required("GNOMCP_KEYS_PATH"),
        auditPath: optional("GNOMCP_AUDIT_PATH") ?? join(homedir(), ".local", "state", "nauarch", "gnomcp-audit.jsonl"),
        profile: gnomcpProfile,
        key: optional("NAUARCH_GNOMCP_KEY") ?? "nauarch",
      })
    : null;
  if (gnomcp) {
    const agent = await gnomcp.address();
    if (agent !== chain.address) throw new Error(`gnomcp signs as ${agent}, but the Nauarch is ${chain.address}`);
    log(`the Nauarch plays through gnomcp (${gnomcpProfile})`);
  }
  const seat = gnomcp ? new GnomcpSeat(chain.address, chain, gnomcp, required("NAUARCH_REALM")) : chain;
  const voice = new Voice(
    { url: optional("NAUARCH_MODEL_URL"), key: optional("NAUARCH_MODEL_KEY"), model: optional("NAUARCH_MODEL"), timeoutMs: number("NAUARCH_MODEL_TIMEOUT_MS", DEFAULT_MODEL_TIMEOUT_MS) },
    Math.random,
  );
  const dataDir = realmDir(optional("NAUARCH_DATA_DIR") ?? join(homedir(), ".local", "share", "nauarch-agent"), required("NAUARCH_REALM"));
  const store = new BoardStore(dataDir);
  const journal = new Journal(join(dataDir, "evidence"));
  const admiral = new Admiral(seat, store, voice, log, undefined, journal);
  const port = await openHarbour(chain, journal, store);
  const tickMs = number("NAUARCH_TICK_MS", DEFAULT_TICK_MS);
  log(`the Nauarch ${chain.address} takes command (${voice.modelled ? "model voice" : "built-in voice"})`);
  let stopping = false;
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => (stopping = true));
  while (!stopping) {
    try {
      await admiral.tick();
      if (port) await port.harbour.sample(await chain.height());
    } catch (err) {
      log(`tick failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    await new Promise((r) => setTimeout(r, tickMs));
  }
  if (port) await new Promise<void>((resolve) => port.server.close(() => resolve()));
  await gnomcp?.close();
  log("the Nauarch leaves the bridge");
}

async function openHarbour(chain: Chain, journal: Journal, boards: BoardStore): Promise<{ harbour: Harbour; server: Server } | null> {
  const port = optional("HARBOUR_PORT");
  if (port === null) return null;
  const purseFile = optional("HARBOUR_MNEMONIC_FILE");
  const purse = purseFile ? await Purse.connect(required("GNO_RPC_URL"), readFileSync(purseFile, "utf8").trim()) : null;
  const harbour = new Harbour({
    realm: chain,
    journal,
    boards,
    faucet: purse,
    grantUgnot: number("HARBOUR_GRANT_UGNOT", DEFAULT_GRANT_UGNOT),
    minUgnot: number("HARBOUR_MIN_UGNOT", DEFAULT_MIN_UGNOT),
    guestsPerIpHour: number("HARBOUR_GUESTS_PER_IP_HOUR", DEFAULT_GUESTS_PER_IP_HOUR),
    guestsPerIpDay: number("HARBOUR_GUESTS_PER_IP_DAY", DEFAULT_GUESTS_PER_IP_DAY),
    guestsPerDay: number("HARBOUR_GUESTS_PER_DAY", DEFAULT_GUESTS_PER_DAY),
    origins: (optional("HARBOUR_ORIGINS") ?? "").split(",").map((o) => o.trim()).filter(Boolean),
    trustProxy: optional("HARBOUR_TRUST_PROXY") === "1",
    now: Date.now,
    log,
  });
  const host = optional("HARBOUR_HOST") ?? "127.0.0.1";
  const server = harbour.server();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(Number(port), host, () => {
      server.off("error", reject);
      resolve();
    });
  });
  log(`the harbour is open on ${host}:${port}${purse ? `, fuel from ${purse.address}` : ", no fuel purse"}`);
  return { harbour, server };
}

main().catch((err) => {
  log(`fatal: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
