export interface AppConfig {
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

export function readConfig(env: Record<string, string | undefined>): AppConfig {
  const realm = (env.VITE_NAUARCH_REALM ?? "").trim();
  if (!REALM.test(realm)) throw new Error("VITE_NAUARCH_REALM is not a gno.land realm path");
  const chainId = (env.VITE_GNO_CHAIN_ID ?? "").trim();
  if (!CHAIN_ID.test(chainId)) throw new Error("VITE_GNO_CHAIN_ID is not set");
  return {
    apiUrl: checkUrl("VITE_API_URL", env.VITE_API_URL, true),
    rpcUrl: checkUrls("VITE_GNO_RPC_URL", env.VITE_GNO_RPC_URL),
    realm,
    chainId,
    explorerUrl: checkUrl("VITE_EXPLORER_URL", env.VITE_EXPLORER_URL, true),
    gnowebUrl: checkUrl("VITE_GNOWEB_URL", env.VITE_GNOWEB_URL, true),
    repoUrl: checkUrl("VITE_REPO_URL", env.VITE_REPO_URL, true),
  };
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
