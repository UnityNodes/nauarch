import { BadgeCheck, CircleAlert } from "lucide-react";
import type { NauarchLine } from "@/game/session";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn, short } from "@/lib/utils";
import { NauarchPortrait, type Mood } from "./NauarchPortrait";

interface NauarchBubbleProps {
  readonly line: NauarchLine | null;
  readonly thinking: boolean;
  readonly fallback: string;
  readonly txHref: (hash: string | null) => string | null;
  readonly note?: string | null;
  readonly opponent?: string | null;
  readonly inviting?: boolean;
  readonly mood?: Mood;
  readonly name?: string;
}

export function NauarchBubble({ line, thinking, fallback, txHref, note = null, opponent = null, inviting = false, mood = "calm", name = "The Nauarch" }: NauarchBubbleProps) {
  const href = line ? txHref(line.tx) : null;
  if (opponent) return <RivalBubble name={opponent} thinking={thinking} inviting={inviting} />;
  return (
    <section aria-live="polite" aria-label={name} className="grid max-w-[min(420px,calc(100vw-32px))] grid-cols-[52px_minmax(0,1fr)] items-end gap-2.5 max-sm:grid-cols-[40px_minmax(0,1fr)] max-sm:gap-2 short:max-w-[min(260px,calc(100vw-330px))] short:grid-cols-[28px_minmax(0,1fr)] short:gap-1.5">
      <div aria-hidden className={cn("size-[52px] rounded-full max-sm:size-10 short:size-7", thinking && "animate-think")}>
        <NauarchPortrait mood={thinking ? "thinking" : mood} className="size-[52px] max-sm:size-10 short:size-7" />
      </div>
      <div key={line?.at ?? "idle"} className="grid min-w-0 animate-rise gap-1 rounded-[14px_14px_14px_4px] border border-line bg-glass px-3 py-2.5 backdrop-blur-md max-sm:px-2.5 max-sm:py-1.5 short:gap-0.5 short:px-2.5 short:py-1.5">
        <p className="m-0 break-words max-sm:line-clamp-2 max-sm:text-[13px] max-sm:leading-snug short:line-clamp-2 short:text-[11px] short:leading-snug">{thinking ? `${name} is choosing his shot…` : line ? line.text : fallback}</p>
        {note && !thinking && <p className="m-0 text-[11px] text-muted short:line-clamp-1 short:text-[9px]">{note}</p>}
        {line && !thinking && (
          <Popover>
            <PopoverTrigger className="justify-self-start font-mono text-[11px] text-muted hover:text-ink short:text-[9px]">
              {line.tx ? (
                <span className="inline-flex items-center gap-1">
                  <BadgeCheck className="size-3.5 text-ok" aria-hidden />
                  <b className="font-semibold text-ok">on chain</b> · said by his account
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <CircleAlert className="size-3.5 text-hit" aria-hidden />
                  not on chain yet
                </span>
              )}
            </PopoverTrigger>
            <PopoverContent>
              <p className="mb-2 text-ink">
                {line.tx
                  ? "He said this in a Speak transaction. The realm accepts Speak only from the Nauarch's own account, so nobody else can put words in his mouth."
                  : "This line has not reached the chain yet. It will show its transaction once the block lands."}
              </p>
              {href && (
                <a className="font-mono text-brass underline-offset-2 hover:underline" href={href} target="_blank" rel="noreferrer">
                  tx {short(line.tx ?? "")}
                </a>
              )}
            </PopoverContent>
          </Popover>
        )}
      </div>
    </section>
  );
}

function RivalBubble({ name, thinking, inviting }: { readonly name: string; readonly thinking: boolean; readonly inviting: boolean }) {
  return (
    <section aria-live="polite" aria-label="Your opponent" className="grid max-w-[min(420px,calc(100vw-32px))] grid-cols-[52px_minmax(0,1fr)] items-end gap-2.5">
      <div aria-hidden className={cn("grid size-[52px] place-items-center rounded-full border-2 border-ok bg-[radial-gradient(circle_at_40%_35%,#2b4a5c,#0e171d_75%)] font-display text-2xl font-bold", thinking && "animate-think")}>
        {inviting ? "?" : name.slice(0, 1).toUpperCase()}
      </div>
      <div className="grid min-w-0 gap-1 rounded-[14px_14px_14px_4px] border border-line bg-glass px-3 py-2.5 backdrop-blur-md">
        <p className="m-0 break-words">{inviting ? "Send the link to a friend. The duel starts as soon as they accept." : thinking ? `${name} is aiming…` : `Duel with ${name}. Every answer is proven on chain.`}</p>
        <p className="m-0 font-mono text-[11px] text-muted">friendly duel · no gold at stake</p>
      </div>
    </section>
  );
}
