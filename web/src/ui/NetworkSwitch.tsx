import { Check } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { activeNetwork, chooseNetwork, mainnetConfigured, type Network } from "@/lib/network";
import { cn } from "@/lib/utils";

const CHOICES: readonly { readonly id: Network; readonly label: string; readonly line: string }[] = [
  { id: "testnet", label: "Testnet", line: "Gno.land testnet. The same game, test GNOT." },
  { id: "mainnet", label: "Mainnet", line: "Gno.land mainnet. The same game, real GNOT." },
];

function Dot({ network }: { readonly network: Network }) {
  return <span className={cn("size-2 rounded-full", network === "mainnet" ? "bg-brass" : "bg-ok")} aria-hidden />;
}

export function NetworkSwitch() {
  if (!mainnetConfigured()) return null;
  const here = activeNetwork();
  const label = here === "mainnet" ? "Mainnet" : "Testnet";
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Network: ${label}`}
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-glass px-3 text-xs font-semibold text-ink backdrop-blur-md hover:border-brass data-[state=open]:border-brass"
      >
        <Dot network={here} />
        {label}
      </PopoverTrigger>
      <PopoverContent align="end" className="grid w-64 gap-1 p-1.5">
        {CHOICES.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={c.id === here}
            onClick={() => c.id !== here && chooseNetwork(c.id)}
            className={cn("grid grid-cols-[auto_1fr_auto] items-center gap-x-2 rounded-lg px-2.5 py-2 text-left hover:bg-white/5", c.id === here && "bg-white/8")}
          >
            <Dot network={c.id} />
            <span className="text-sm font-semibold text-ink">{c.label}</span>
            {c.id === here ? <Check className="size-4 text-brass" aria-hidden /> : <span />}
            <span className="col-start-2 col-end-4 text-xs text-muted">{c.line}</span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
