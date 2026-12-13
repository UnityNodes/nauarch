import { PerfPanel } from "@/perf/PerfPanel";
import { Anchor, ExternalLink } from "lucide-react";
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Shipwreck } from "@/ui/Shipwreck";
import { Shell } from "@/ui/Shell";
import "@/lib/musicBox";
import { canonicalPath, captureLinks, currentRoute, isKnownPath, pageKey, subscribeRoute } from "@/lib/router";
import { readNetworks, realmLink, type AppConfig } from "@/lib/config";
import { activeNetwork, chooseNetwork, probeRealm, type RealmState } from "@/lib/network";

const AdmiraltyPage = lazy(() => import("@/pages/AdmiraltyPage").then((m) => ({ default: m.AdmiraltyPage })));
const FleetPage = lazy(() => import("@/pages/FleetPage").then((m) => ({ default: m.FleetPage })));
const CaptainsPage = lazy(() => import("@/pages/CaptainsPage").then((m) => ({ default: m.CaptainsPage })));
const DocsPage = lazy(() => import("@/pages/docs/DocsPage").then((m) => ({ default: m.DocsPage })));
const FairPlayPage = lazy(() => import("@/pages/FairPlayPage").then((m) => ({ default: m.FairPlayPage })));
const ReplayPage = lazy(() => import("@/pages/ReplayPage").then((m) => ({ default: m.ReplayPage })));
const TreasuryPage = lazy(() => import("@/pages/TreasuryPage").then((m) => ({ default: m.TreasuryPage })));
const PlayRoute = lazy(() => import("@/pages/PlayRoute").then((m) => ({ default: m.Play })));
const VerifyPage = lazy(() => import("@/pages/VerifyPage").then((m) => ({ default: m.VerifyPage })));

const TITLES: Record<string, string> = {
  admiralty: "Admiralty map",
  treasury: "Treasury",
  fleet: "Your fleet",
  "fair-play": "Fair play",
  captains: "Captains",
  docs: "How it works",
};

function titleFor(key: string): string {
  if (key.startsWith("verify/")) return `Battle #${key.slice(7)}, proven`;
  if (key.startsWith("replay")) return "Replay";
  return TITLES[key] ?? "";
}

export function App() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute, currentRoute);
  useEffect(() => captureLinks(), []);
  useEffect(() => {
    const page = isKnownPath(canonicalPath(route.split(/[?#]/)[0] ?? "/")) ? titleFor(pageKey(route)) : "No such page";
    document.title = page ? `${page} · Nauarch` : "Nauarch · naval battle on gno.land";
  }, [route]);
  return (
    <Shipwreck
      key={pageKey(route)}
      fallback={(reload) => (
        <Shell title="Lost at sea" text="This page hit a reef. Battles live on chain, so if you were in one, a reload brings you back to it.">
          <Button variant="brass" onClick={reload}>
            <Anchor aria-hidden />
            Reload
          </Button>
        </Shell>
      )}
    >
      <Suspense fallback={<Shell title="Nauarch" text="Raising the charts…" />}>
        <Routes />
      </Suspense>
      <PerfPanel />
    </Shipwreck>
  );
}

function loadConfig(): AppConfig | Error {
  try {
    const networks = readNetworks(import.meta.env as Record<string, string | undefined>);
    return activeNetwork() === "mainnet" && networks.mainnet ? networks.mainnet : networks.testnet;
  } catch (err) {
    return err instanceof Error ? err : new Error("bad configuration");
  }
}

const CONFIG = loadConfig();

function Routes() {
  const cfg = CONFIG;
  if (cfg instanceof Error) return <Shell title="Harbour closed" text={`Configuration error: ${cfg.message}`} />;
  if (cfg.network === "mainnet") return <MainnetGate cfg={cfg} />;
  return <Pages cfg={cfg} />;
}

function MainnetGate({ cfg }: { readonly cfg: AppConfig }) {
  const [state, setState] = useState<RealmState | null>(null);
  useEffect(() => {
    let live = true;
    void probeRealm(cfg.rpcUrl, cfg.realm).then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, [cfg]);
  if (state === null) return <Shell title="Nauarch" text="Raising the mainnet charts…" />;
  if (state !== "waiting") return <Pages cfg={cfg} />;
  const href = realmLink(cfg);
  return (
    <Shell
      title="Mainnet is on its way"
      text="Nauarch is deployed to Gno.land mainnet and waits for the Gno team to enable the package. Until then the same game runs on testnet."
    >
      <Button variant="brass" onClick={() => chooseNetwork("testnet")}>
        <Anchor aria-hidden />
        Play on testnet
      </Button>
      {href && (
        <Button asChild variant="glass">
          <a href={href} target="_blank" rel="noreferrer">
            <ExternalLink aria-hidden />
            See the realm on gno.land
          </a>
        </Button>
      )}
    </Shell>
  );
}

function Pages({ cfg }: { readonly cfg: AppConfig }) {
  const path = canonicalPath(window.location.pathname);
  const verify = /^\/verify\/(\d{1,15})$/.exec(path);
  if (verify) return <VerifyPage cfg={cfg} gameId={Number(verify[1])} />;
  if (path === "/admiralty") return <AdmiraltyPage cfg={cfg} />;
  if (path === "/treasury") return <TreasuryPage cfg={cfg} />;
  if (path === "/fleet") return <FleetPage cfg={cfg} />;
  if (path === "/fair-play") return <FairPlayPage cfg={cfg} />;
  if (path === "/captains") return <CaptainsPage cfg={cfg} />;
  if (path === "/docs") return <DocsPage cfg={cfg} />;
  const replay = /^\/replay(?:\/(\d{1,15}))?$/.exec(path);
  if (replay) return <ReplayPage cfg={cfg} gameId={replay[1] ? Number(replay[1]) : null} />;
  if (!isKnownPath(path))
    return (
      <Shell title="No such page" text={`Nothing is moored at ${path}.`}>
        <Button asChild variant="brass">
          <a href="/">
            <Anchor aria-hidden />
            Back to the harbour
          </a>
        </Button>
      </Shell>
    );
  return <PlayRoute cfg={cfg} />;
}

