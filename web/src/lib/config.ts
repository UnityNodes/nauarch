import type { Network } from "./network";

export interface AppConfig {
  readonly network: Network;
  readonly apiUrl: string;
  readonly rpcUrl: string;
  readonly realm: string;
  readonly chainId: string;
  readonly explorerUrl: string;
  readonly gnowebUrl: string;
  readonly repoUrl: string;
}

const REALM = /^gno\.land\/r\/[a-z0-9_]+(\/[a-z0-9_]+)*(\/v\d+)?$/;
const CHAIN_ID = /^[a-z0-9-]{1,40}$/;
const TX_HASH = /^[A-Za-z0-9+/=_-]{32,100}$/;
const ADDRESS = /^g1[02-9ac-hj-np-z]{38}$/;

function isLocal(u: URL): boolean {
  return u.hostname === "localhost" || u.hostname === "127.0.0.1";
}

export function checkUrl(name: string, raw: string | undefined, allowEmpty: boolean): string {
  const value = (raw ?? "").trim().replace(/\/+$/, "");
  if (!value) {
    if (allowEmpty) return "";
    throw new Error(`${name} is not set`);
  }
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    throw new Error(`${name} is not a URL`);
  }
  if (u.protocol !== "https:" && !(u.protocol === "http:" && isLocal(u))) throw new Error(`${name} must use https`);
  if (u.username || u.password) throw new Error(`${name} must not carry credentials`);
  return value;
}

function checkUrls(name: string, raw: string | undefined): string {
  const list = (raw ?? "").split(",").map((u) => u.trim()).filter(Boolean);
  if (list.length === 0) throw new Error(`${name} is not set`);
  return list.map((u) => checkUrl(name, u, false)).join(",");
}

interface EnvNames {
  readonly realm: string;
  readonly chainId: string;
  readonly rpc: string;
  readonly api: string;
  readonly explorer: string;
  readonly gnoweb: string;
}

const TESTNET_ENV: EnvNames = {
  realm: "VITE_NAUARCH_REALM",
  chainId: "VITE_GNO_CHAIN_ID",
  rpc: "VITE_GNO_RPC_URL",
  api: "VITE_API_URL",
  explorer: "VITE_EXPLORER_URL",
  gnoweb: "VITE_GNOWEB_URL",
};

const MAINNET_ENV: EnvNames = {
  realm: "VITE_MAINNET_REALM",
  chainId: "VITE_MAINNET_CHAIN_ID",
  rpc: "VITE_MAINNET_RPC_URL",
  api: "VITE_MAINNET_API_URL",
  explorer: "VITE_MAINNET_EXPLORER_URL",
  gnoweb: "VITE_MAINNET_GNOWEB_URL",
};

function readProfile(env: Record<string, string | undefined>, network: Network, names: EnvNames): AppConfig {
  const realm = (env[names.realm] ?? "").trim();
  if (!REALM.test(realm)) throw new Error(`${names.realm} is not a gno.land realm path`);
  const chainId = (env[names.chainId] ?? "").trim();
  if (!CHAIN_ID.test(chainId)) throw new Error(`${names.chainId} is not set`);
  return {
    network,
    apiUrl: checkUrl(names.api, env[names.api], true),
    rpcUrl: checkUrls(names.rpc, env[names.rpc]),
    realm,
    chainId,
    explorerUrl: checkUrl(names.explorer, env[names.explorer], true),
    gnowebUrl: checkUrl(names.gnoweb, env[names.gnoweb], true),
    repoUrl: checkUrl("VITE_REPO_URL", env.VITE_REPO_URL, true),
  };
}

export function readConfig(env: Record<string, string | undefined>): AppConfig {
  return readProfile(env, "testnet", TESTNET_ENV);
}

export interface Networks {
  readonly testnet: AppConfig;
  readonly mainnet: AppConfig | null;
}

export function readNetworks(env: Record<string, string | undefined>): Networks {
  const testnet = readConfig(env);
  if (!(env.VITE_MAINNET_REALM ?? "").trim()) return { testnet, mainnet: null };
  const mainnet = readProfile(env, "mainnet", MAINNET_ENV);
  if (mainnet.chainId === testnet.chainId) throw new Error("VITE_MAINNET_CHAIN_ID must differ from the testnet chain");
  return { testnet, mainnet };
}

export function txLink(cfg: AppConfig, hash: string | null | undefined): string | null {
  if (!hash || !cfg.explorerUrl || !TX_HASH.test(hash)) return null;
  return `${cfg.explorerUrl}/transactions/details?txhash=${encodeURIComponent(hash)}&chainId=${encodeURIComponent(cfg.chainId)}`;
}

export function accountLink(cfg: AppConfig, account: string): string | null {
  if (!cfg.explorerUrl || !ADDRESS.test(account)) return null;
  return `${cfg.explorerUrl}/account/${account}?chainId=${encodeURIComponent(cfg.chainId)}`;
}

export function realmLink(cfg: AppConfig, path = ""): string | null {
  if (!cfg.gnowebUrl) return null;
  return `${cfg.gnowebUrl}/${cfg.realm.replace(/^gno\.land\//, "")}${path ? `:${path}` : ""}`;
}

export function networkOf(chainId: string): string {
  if (chainId === "gnoland-1") return "Gno.land mainnet";
  if (chainId === "dev") return "local gnodev";
  return `Gno.land testnet ${chainId}`;
}
