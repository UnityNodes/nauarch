import { Maximize2, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const PHONE_UPRIGHT = "(orientation: portrait) and (pointer: coarse) and (max-width: 640px)";

function upright(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(PHONE_UPRIGHT).matches;
}

function usePhoneUpright(): boolean {
  const [now, setNow] = useState(upright);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(PHONE_UPRIGHT);
    const change = (e: { matches: boolean }) => setNow(e.matches);
    setNow(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  return now;
}

interface LockableOrientation {
  lock?: (o: "landscape") => Promise<void>;
}

function canLock(): boolean {
  const orientation = (screen as { orientation?: LockableOrientation }).orientation;
  return typeof document.documentElement.requestFullscreen === "function" && typeof orientation?.lock === "function";
}

async function lockSideways(): Promise<void> {
  await document.documentElement.requestFullscreen({ navigationUI: "hide" });
  await (screen.orientation as LockableOrientation).lock?.("landscape");
}

export function RotateGate({ active }: { readonly active: boolean }) {
  const phoneUpright = usePhoneUpright();
  const [lockable, setLockable] = useState(canLock);
  if (!active || !phoneUpright) return null;
  const turn = () => {
    lockSideways().catch(() => setLockable(false));
  };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rotate-title"
      className="fixed inset-0 z-[100] grid place-items-center bg-[radial-gradient(120%_80%_at_50%_0%,#2e4952,#0e171d_70%)] px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-center"
    >
      <div className="grid justify-items-center gap-4">
        <Smartphone className="size-14 animate-sideways text-brass motion-reduce:animate-none motion-reduce:rotate-90" aria-hidden />
        <h2 id="rotate-title" className="m-0 font-display text-3xl font-bold uppercase">
          Turn your phone sideways
        </h2>
        <p className="m-0 max-w-[30ch] text-sm text-muted">The sea needs the whole width of the screen. Turn your device sideways to carry on.</p>
        {lockable && (
          <Button variant="brass" onClick={turn}>
            <Maximize2 aria-hidden />
            Play full screen
          </Button>
        )}
      </div>
    </div>
  );
}
