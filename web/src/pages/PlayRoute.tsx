import { Anchor, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { signedOnBefore, useBoot } from "@/game/useGame";
import { useHarbourStats } from "@/game/useHarbour";
import type { AppConfig } from "@/lib/config";
import { sound } from "@/lib/sound";
import { PlayPage } from "@/pages/PlayPage";
import { subscribeRoute } from "@/lib/router";
import { duelFromLocation } from "@/ui/DuelCards";
import { Landing } from "@/ui/Landing";
import { Shell } from "@/ui/Shell";
import { chooseNetwork } from "@/lib/network";
import { ADENA_INSTALL_URL, guestAllowed, saveWallet, savedWallet } from "@/lib/adena";
import { browserStorage } from "@/lib/storage";

const LANDED = "nauarch.landed";
const HOME = "home";

function landedBefore(): boolean {
  try {
    return window.sessionStorage.getItem(LANDED) === "1";
  } catch {
    return false;
  }
}

function forgetLanded(): void {
  try {
    window.sessionStorage.removeItem(LANDED);
  } catch {
    return;
  }
}

function askedForHome(): boolean {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(HOME)) return false;
  url.searchParams.delete(HOME);
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  return true;
}

function markLanded(): void {
  try {
    window.sessionStorage.setItem(LANDED, "1");
  } catch {
    return;
  }
}

export function Play({ cfg }: { readonly cfg: AppConfig }) {
  const stats = useHarbourStats(cfg);
  const [landing, setLanding] = useState(() => askedForHome() || (duelFromLocation(window.location.search, window.location.hash, window.location.pathname) === null && !landedBefore()));
  const [known] = useState(() => signedOnBefore(browserStorage()));
  const { boot, retry } = useBoot(cfg, !landing || known);
  const home = useCallback(() => {
    forgetLanded();
    setLanding(true);
  }, []);
  useEffect(() => subscribeRoute(() => askedForHome() && home()), [home]);
  const [fresh, setFresh] = useState(false);
  const enter = useCallback(() => {
    markLanded();
    sound.unlock();
    setFresh(true);
    setLanding(false);
  }, []);
  if (boot.kind === "ready") return <PlayPage cfg={cfg} session={boot.session} stats={stats} landing={landing} onEnter={enter} openSetup={fresh} />;
  if (boot.kind === "error" && !landing)
    return (
      <Shell title="Could not board" text={boot.message}>
        {boot.retryable && (
          <Button variant="brass" onClick={retry}>
            <Anchor aria-hidden />
            Try again
          </Button>
        )}
        {!guestAllowed() && (
          <>
            <a href={ADENA_INSTALL_URL} target="_blank" rel="noreferrer" className="text-sm font-semibold text-ink underline-offset-2 hover:underline">
              Get Adena
            </a>
            <button type="button" onClick={() => chooseNetwork("testnet")} className="text-sm font-semibold text-ink underline-offset-2 hover:underline">
              Play free on testnet
            </button>
          </>
        )}
        {guestAllowed() && savedWallet(browserStorage()) === "adena" && (
          <Button
            variant="glass"
            onClick={() => {
              saveWallet(browserStorage(), "guest");
              retry();
            }}
          >
            Play as a guest instead
          </Button>
        )}
        <a href="/?home" className="text-sm text-muted underline-offset-2 hover:underline">
          Back to the harbour
        </a>
      </Shell>
    );
  if (landing)
    return (
      <main className="fixed inset-0 bg-[radial-gradient(120%_80%_at_70%_0%,#2e4952,#0e171d_70%)]">
        <Landing stats={stats} ready={boot.kind === "idle" || boot.kind === "error"} onEnter={boot.kind === "error" ? () => { retry(); enter(); } : enter} />
      </main>
    );
  return (
    <Shell title="Nauarch" text={savedWallet(browserStorage()) === "adena" ? "Signing you on with Adena. Approve the request in your wallet." : "Signing you on as a captain. No wallet, no popups."}>
      <Loader2 className="size-5 animate-spin text-brass" aria-label="Loading" />
    </Shell>
  );
}
