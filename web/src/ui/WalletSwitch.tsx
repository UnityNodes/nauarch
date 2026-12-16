import { ExternalLink, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { ADENA_INSTALL_URL, findAdena, guestAllowed, saveWallet, savedWallet, type WalletKind } from "@/lib/adena";
import { hasGuestKey } from "@/lib/guest";
import { browserStorage } from "@/lib/storage";
import { cn } from "@/lib/utils";

function switchTo(kind: WalletKind): void {
  saveWallet(browserStorage(), kind);
  window.location.reload();
}

export function WalletSwitch({ accountId, className }: { readonly accountId?: string | null; readonly className?: string }) {
  const [kind] = useState<WalletKind>(() => savedWallet(browserStorage()));
  const [hasAdena, setHasAdena] = useState(() => findAdena() !== null);
  const [guest] = useState(() => hasGuestKey(browserStorage()));
  useEffect(() => {
    if (hasAdena) return;
    const t = setTimeout(() => setHasAdena(findAdena() !== null), 1500);
    return () => clearTimeout(t);
  }, [hasAdena]);
  const short = accountId ? `${accountId.slice(0, 7)}…${accountId.slice(-4)}` : null;
  return (
    <p className={cn("m-0 inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted", className)}>
      <Wallet className="size-4 text-brass" aria-hidden />
      {kind === "adena" ? (
        <>
          <span>
            Signing with <b className="font-semibold text-ink">Adena</b>
            {short ? ` · ${short}` : ""}
          </span>
          {guestAllowed() && (
            <button type="button" onClick={() => switchTo("guest")} className="font-semibold underline-offset-4 hover:text-ink hover:underline">
              Play as guest
            </button>
          )}
        </>
      ) : hasAdena ? (
        <>
          <span>{guest ? "Playing with a guest key, no wallet needed." : "Play with a guest key, no wallet needed."}</span>
          <button type="button" onClick={() => switchTo("adena")} className="font-semibold text-ink underline-offset-4 hover:underline">
            Connect Adena
          </button>
        </>
      ) : (
        <>
          <span>{guest ? "Playing with a guest key, no wallet needed." : "Play with a guest key, no wallet needed."}</span>
          <a href={ADENA_INSTALL_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold underline-offset-4 hover:text-ink hover:underline">
            Get Adena to play as a captain whose relics live in your own wallet
            <ExternalLink className="size-3" aria-hidden />
          </a>
        </>
      )}
    </p>
  );
}
