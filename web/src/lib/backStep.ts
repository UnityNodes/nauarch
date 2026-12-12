import { useEffect, useRef } from "react";

const MARK = "nauarchStep";

function onStep(state: unknown): boolean {
  return typeof state === "object" && state !== null && (state as Record<string, unknown>)[MARK] === true;
}

export function useBackStep(open: boolean, close: () => void): void {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  }, [close]);
  useEffect(() => {
    if (!open) return;
    let popped = false;
    window.history.pushState({ ...(window.history.state ?? {}), [MARK]: true }, "");
    const onPop = (e: PopStateEvent) => {
      if (onStep(e.state)) return;
      popped = true;
      closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!popped && onStep(window.history.state)) window.history.back();
    };
  }, [open]);
}
