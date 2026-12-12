import type { Viewer } from "./chain";

export const DEFAULT_SKIN = "brine";

export interface CatalogSkin {
  readonly name: string;
  readonly title: string;
  readonly rank: string;
  readonly price: string;
  readonly minted: number;
}

export interface MedalInfo {
  readonly kind: string;
  readonly title: string;
  readonly note: string;
}

export interface Catalog {
  readonly collection: string;
  readonly supply: number;
  readonly skins: readonly CatalogSkin[];
  readonly medals: readonly MedalInfo[];
}

export interface Relic {
  readonly id: string;
  readonly kind: "flagship" | "skin" | "medal";
  readonly name: string;
}

export interface EarnedMedal {
  readonly kind: string;
  readonly battle: number;
  readonly minted: boolean;
}

export interface RelicsView {
  readonly account: string;
  readonly relics: readonly Relic[];
  readonly earned: readonly EarnedMedal[];
  readonly equipped: string | null;
  readonly streak: number;
}

export interface Cabin {
  readonly catalog: Catalog;
  readonly relics: RelicsView;
  readonly all: readonly string[];
  readonly owned: readonly string[];
  readonly tokens: Readonly<Record<string, string>>;
  readonly flagship: string | null;
}

export function cabinOf(catalog: Catalog, relics: RelicsView): Cabin {
  const skins = relics.relics.filter((r) => r.kind === "skin");
  const tokens: Record<string, string> = {};
  for (const s of skins) tokens[s.name] ??= s.id;
  const owned = [...new Set([DEFAULT_SKIN, ...skins.map((s) => s.name)])];
  return {
    catalog,
    relics,
    all: catalog.skins.map((s) => s.name),
    owned,
    tokens,
    flagship: relics.relics.find((r) => r.kind === "flagship")?.id ?? null,
  };
}

export async function readCabin(viewer: Viewer, accountId: string): Promise<Cabin> {
  const [catalog, relics] = await Promise.all([viewer.view<Catalog>("catalog"), viewer.view<RelicsView>("relics", { account_id: accountId })]);
  return cabinOf(catalog, relics);
}

export type SkinOffer =
  | { readonly kind: "owned" }
  | { readonly kind: "free" }
  | { readonly kind: "rank"; readonly rank: string }
  | { readonly kind: "buy"; readonly ugnot: number }
  | { readonly kind: "season" };

const RANK_ORDER = ["Ensign", "Lieutenant", "Captain", "Commodore", "Admiral"];

export function offerFor(cabin: Cabin, name: string, myRank: string): SkinOffer {
  if (cabin.tokens[name]) return { kind: "owned" };
  const s = cabin.catalog.skins.find((x) => x.name === name);
  if (!s) return { kind: "owned" };
  const ugnot = Number(s.price);
  if (ugnot < 0) return { kind: "season" };
  if (ugnot > 0) return { kind: "buy", ugnot };
  return RANK_ORDER.indexOf(myRank) >= RANK_ORDER.indexOf(s.rank) ? { kind: "free" } : { kind: "rank", rank: s.rank };
}

export function gnotText(ugnot: number): string {
  return `${(ugnot / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 6 })} GNOT`;
}
