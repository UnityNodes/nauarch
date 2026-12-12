import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchAdmiralty, fetchTreasury } from "@/lib/api";
import { makeViewer } from "@/lib/chain";
import type { AppConfig } from "@/lib/config";
import type { AdmiraltyView, TreasuryView } from "@/lib/views";
import { catalogSkins, equippedSkin, equipSkin, ownedSkins, skinLook, type SkinLook } from "@/lib/skins";
import { readBounties, type BountyBoard } from "@/lib/season";
import { browserStorage } from "@/lib/storage";

const STATS_REFRESH_MS = 30_000;

export interface HarbourStats {
  readonly admiralty: AdmiraltyView | null;
  readonly treasury: TreasuryView | null;
}

export function useHarbourStats(cfg: AppConfig): HarbourStats {
  const [stats, setStats] = useState<HarbourStats>({ admiralty: null, treasury: null });
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async (): Promise<void> => {
      const [a, t] = await Promise.allSettled([fetchAdmiralty(cfg.apiUrl), fetchTreasury(cfg.apiUrl)]);
      if (!alive) return;
      setStats((prev) => ({
        admiralty: a.status === "fulfilled" ? (a.value.current ?? prev.admiralty) : prev.admiralty,
        treasury: t.status === "fulfilled" ? (t.value.current ?? prev.treasury) : prev.treasury,
      }));
      timer = setTimeout(() => void load(), STATS_REFRESH_MS);
    };
    void load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [cfg]);
  return stats;
}

export interface Skins {
  readonly all: readonly string[];
  readonly owned: readonly string[];
  readonly equipped: string | null;
  readonly look: SkinLook | null;
  readonly failed: boolean;
  readonly equip: (name: string | null) => void;
  readonly reload: () => void;
}

export function useSkins(cfg: AppConfig, accountId: string, fly?: (token: string) => Promise<boolean>): Skins {
  const [all, setAll] = useState<readonly string[]>([]);
  const [owned, setOwned] = useState<readonly string[]>([]);
  const [equipped, setEquipped] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [tokens, setTokens] = useState<Readonly<Record<string, string>>>({});
  const [flown, setFlown] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((n) => n + 1), []);
  useEffect(() => {
    let alive = true;
    const viewer = makeViewer(cfg.rpcUrl, cfg.realm);
    ownedSkins(viewer, accountId)
      .then(({ all: every, owned: list, equipped: onChain, tokens: held }) => {
        if (!alive) return;
        setTokens(held);
        setFlown(onChain);
        setAll([...new Set([...every, ...catalogSkins()])]);
        setOwned(list);
        setEquipped(equippedSkin(browserStorage(), accountId, list) ?? (onChain && list.includes(onChain) ? onChain : null) ?? list[0] ?? null);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [cfg, accountId, version]);
  const equip = useCallback(
    (name: string | null) => {
      equipSkin(browserStorage(), accountId, name);
      setEquipped(name);
      const token = (name && tokens[name]) || "";
      const target = token ? name : null;
      if (!fly || target === flown) return;
      void fly(token).then((ok) => ok && setFlown(target));
    },
    [accountId, tokens, flown, fly],
  );
  const look = useMemo(() => (equipped ? skinLook(equipped) : null), [equipped]);
  return { all, owned, equipped, look, failed, equip, reload };
}

export function useBounties(cfg: AppConfig, accountId: string, refreshKey: unknown): BountyBoard | null {
  const [board, setBoard] = useState<BountyBoard | null>(null);
  useEffect(() => {
    let alive = true;
    readBounties(makeViewer(cfg.rpcUrl, cfg.realm), accountId)
      .then((b) => alive && setBoard(b))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [cfg, accountId, refreshKey]);
  return board;
}

export function useRivalLook(cfg: AppConfig, rivalId: string | null): SkinLook | null {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    setName(null);
    if (!rivalId) return;
    let alive = true;
    ownedSkins(makeViewer(cfg.rpcUrl, cfg.realm), rivalId)
      .then(({ owned, equipped }) => alive && setName(equipped && owned.includes(equipped) ? equipped : (owned[0] ?? null)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [cfg, rivalId]);
  return useMemo(() => (name ? skinLook(name) : null), [name]);
}
