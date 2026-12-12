import { Clapperboard, Anchor, BadgeCheck, Coins, ExternalLink, Map as MapIcon, ShieldCheck, Swords } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { findShowcases } from "@/game/replay";
import { makeViewer } from "@/lib/chain";
import { networkOf, realmLink, type AppConfig } from "@/lib/config";
import type { ConfigView } from "@/lib/views";
import { cn } from "@/lib/utils";
import { PageShell, Panel } from "@/ui/PageShell";

interface Chapter {
  readonly at: number;
  readonly title: string;
  readonly line: string;
}

const VIDEO = "/demo/trailer.mp4";
const CHAPTERS = "/demo/chapters.json";

const STACK = ["Gno 1.8 realm", "seabed Merkle package", "GRC20 gold", "GRC721 relics", "Render pages", "gnomcp agent", "Adena", "gno-js-client 3.1", "secp256k1 browser key", "React Three Fiber 9"];

const DOORS = [
  { href: "/replay", icon: Clapperboard, title: "Watch a finished battle", line: "Once his side has sunk a captain's fleet, that battle is replayed from the realm and the harbour's record in about a minute, with his lines and his fleet rising from its sealed root at the end." },
  { href: "/", icon: Anchor, title: "Play the Nauarch", line: "Open it in a fresh browser. No wallet, no seed phrase, no popup: your browser makes a key, the harbour fuels it, and you fire in seconds." },
  { href: "/", icon: Swords, title: "Duel a friend", line: "Press Take command, then Duel a friend instead, then Create the duel link, and send it. They play from their own browser, no wallet either, with the same proofs on every answer." },
  { href: "/admiralty", icon: MapIcon, title: "Admiralty map", line: "Where captains hide ships, built only from boards the realm checked at reveal. His higher captains weigh the hot cells when they aim." },
  { href: "/treasury", icon: Coins, title: "Treasury", line: "Bounties shrink and entry fees rise as he grows poor. Play out 50 battles to see his treasury hold." },
] as const;

const PROOFS = [
  ["Hidden boards", "Each board is a Merkle root of 100 salted cells, sealed in the realm before the first shot. Every answer carries a proof the realm checks; at the end the boards are opened and the realm checks each against its root and for a legal fleet. The winner must open theirs to keep the win; the Nauarch's agent opens his in every battle."],
  ["The Nauarch is a player", "He plays from his own account and goes through the same Fire, Answer and Reveal calls as you. His board is sealed when he joins, so he can't move a ship, and he meets the same deadlines."],
  ["His words", "Every line he says is a Speak transaction. The realm accepts Speak only from the account the owner appointed with SetNauarch, so nobody else can put words in his mouth."],
  ["The economy", "Gold is a GRC20 token the realm issues. Entry fees and bounties come from a formula in the realm, driven by the treasury balance and the captain you face and capped at the gold you hold, and the realm holds every stake until the battle ends."],
  ["Relics, seasons and bounties", "Skins, flagships, medals and season colours are GRC721 tokens the realm mints itself. Battle medals, bounties and season XP are recorded inside the same transaction that settles a proven battle, so nobody can award them by hand, and none of them changes a shot. The one exception is the Smuggler medal, which any captain can claim once by finding the hidden cove."],
  ["The map", "Only boards that pass the final check count: one per captain per day, from battles against the Nauarch that lasted at least 20 shots."],
] as const;

const LIMITS = [
  "An illegal fleet is caught only at the final reveal, so the cheat plays until then. A losing side that never reveals is not checked: the web client reveals while you have the game open and the Nauarch's agent reveals in every battle, but a captain with another client can skip it after losing. A zero-knowledge check at the seal is future work.",
  "The Nauarch's agent keeps his board and salts. It can't change them after the seal, but it can see them, and so could whoever runs it.",
  "How he aims and what he says are chosen off chain by the agent. The realm checks that each move is legal and his, not that he followed the map.",
  "The harbour fuels new browser keys from its own purse, with hourly limits per address, hourly and daily caps per network address and a daily cap in total. People sharing one network address may hit them.",
  "Medals, bounties and season standings count battles between any two accounts, so a captain who duels their own second account can farm them. They are cosmetic and pay at most 30 gold a day.",
  "The replay shows only battles the Nauarch won by sinking the whole fleet, because it rebuilds the captain's fleet from his hits.",
] as const;

function fmt(t: number): string {
  return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
}

function useChapters(): readonly Chapter[] | null {
  const [chapters, setChapters] = useState<readonly Chapter[] | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(CHAPTERS)
      .then(async (ch) => {
        if (!ch.ok) return;
        const raw = (await ch.json()) as unknown;
        if (!Array.isArray(raw)) return;
        const list = raw.filter((c): c is Chapter => typeof c?.at === "number" && typeof c?.title === "string" && typeof c?.line === "string");
        if (list.length === 0) return;
        const video = await fetch(VIDEO, { method: "HEAD" });
        if (!video.ok || !(video.headers.get("content-type") ?? "").startsWith("video/")) return;
        if (alive) setChapters(list);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return chapters;
}

function DemoVideo({ chapters }: { readonly chapters: readonly Chapter[] }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(0);
  const active = chapters.reduce((k, c, i) => (now >= c.at ? i : k), 0);
  return (
    <Panel className="lg:grid-cols-[1.6fr_1fr]">
      <div className="grid gap-2">
        <video ref={ref} src={VIDEO} controls preload="metadata" playsInline className="w-full rounded-xl border border-line bg-black" onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)} />
        <p className="m-0 text-xs text-muted">Recorded on an earlier deployment of the realm, whose Admiralty map already held captains' boards. The live realm started fresh, so its map fills as battles are fought.</p>
        <a href={VIDEO} download className="justify-self-start text-xs text-brass underline-offset-2 hover:underline">
          Download the mp4
        </a>
      </div>
      <div className="grid content-start gap-2">
        <p className="m-0 flex justify-between text-xs font-semibold tracking-[0.12em] text-muted uppercase">
          <span>Chapters</span>
          <span>{chapters.length}</span>
        </p>
        <ol className="m-0 grid list-none gap-1 p-0">
          {chapters.map((c, i) => (
            <li key={c.at}>
              <button
                type="button"
                onClick={() => {
                  const v = ref.current;
                  if (!v) return;
                  v.currentTime = c.at;
                  void v.play();
                }}
                className={cn("grid w-full grid-cols-[3rem_1fr] gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/5", i === active && "bg-white/10")}
              >
                <span className="font-mono text-xs text-brass">{fmt(c.at)}</span>
                <span>
                  <span className="block text-sm font-semibold">{c.title}</span>
                  <span className="block text-xs text-muted">{c.line}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </Panel>
  );
}

function useProvenBattle(cfg: AppConfig): number | null {
  const [id, setId] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const viewer = makeViewer(cfg.rpcUrl, cfg.realm);
    viewer
      .view<ConfigView>("config")
      .then((c) => findShowcases(viewer, c.games, 1))
      .then((found) => {
        if (alive && found[0]) setId(found[0].id);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [cfg]);
  return id;
}

function ProvenBattle({ id }: { readonly id: number }) {
  return (
    <a href={`/verify/${id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ok/50 bg-ok/10 p-4 transition-colors hover:border-ok">
      <span className="grid gap-1">
        <span className="inline-flex items-center gap-2 font-display text-xl font-bold">
          <ShieldCheck className="size-5 text-ok" aria-hidden />
          Battle #{id}, proven in your browser
        </span>
        <span className="text-sm text-muted">Your browser re-checks the answers his side gave against the board it sealed before the first shot, and its reveal against that root. Takes a few seconds.</span>
      </span>
      <span className="text-sm font-semibold text-ok">Open the proof →</span>
    </a>
  );
}

export function FairPlayPage({ cfg }: { readonly cfg: AppConfig }) {
  const proven = useProvenBattle(cfg);
  const chapters = useChapters();
  const realmHref = realmLink(cfg);
  return (
    <PageShell
      title="Fair play, proven"
      lede={
        <div className="grid gap-3">
          <p className="m-0 inline-flex items-center gap-2 justify-self-start rounded-full border border-ok/40 bg-ok/10 px-3 py-1 text-xs font-semibold tracking-[0.12em] text-ok uppercase">
            <span className="size-2 rounded-full bg-ok" aria-hidden />
            Live on {networkOf(cfg.chainId)}
          </p>
          <p className="m-0 font-semibold text-ink">Built for skill-game operators whose players say "the bot cheats": here the house bot proves every move.</p>
          <p className="m-0">
            A naval battle you play from a fresh browser without a wallet. Each shot is a transaction to a Gno realm and each answer carries a Merkle proof the realm checks.
            Your opponents are the Nauarch's side: three of his captains and then the admiral himself, all played from his own account. His higher captains learn where captains hide from the boards revealed after earlier battles.
          </p>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {STACK.map((s) => (
              <li key={s} className="rounded-md border border-line bg-white/5 px-2 py-0.5 font-mono text-[11px] tracking-wide text-ink uppercase">
                {s}
              </li>
            ))}
          </ul>
        </div>
      }
    >
      {chapters && <DemoVideo chapters={chapters} />}

      {proven !== null && <ProvenBattle id={proven} />}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {DOORS.map(({ href, icon: Icon, title, line }, i) => (
          <a key={title} href={href} className={cn("grid gap-2 rounded-2xl border border-line bg-glass p-4 backdrop-blur-md transition-colors hover:border-brass", i === 0 && "border-brass/60 bg-brass/10 sm:col-span-2")}>
            <Icon className="size-5 text-brass" aria-hidden />
            <span className="font-display text-xl font-bold">{title}</span>
            <span className="text-sm text-muted">{line}</span>
          </a>
        ))}
      </section>

      <Panel>
        <h2 className="m-0 inline-flex items-center gap-2 font-display text-2xl font-bold">
          <ShieldCheck className="size-5 text-ok" aria-hidden />
          What is proven, and where
        </h2>
        <dl className="m-0 grid gap-3 sm:grid-cols-2">
          {PROOFS.map(([t, d]) => (
            <div key={t} className="grid gap-1">
              <dt className="text-sm font-semibold">{t}</dt>
              <dd className="m-0 text-sm text-muted">{d}</dd>
            </div>
          ))}
        </dl>
        <p className="m-0 inline-flex flex-wrap items-center gap-2 text-sm">
          <BadgeCheck className="size-4 text-ok" aria-hidden />
          After a battle against the Nauarch, press Verify: your browser re-checks the answers and the reveal the harbour hands over against the root he sealed in the realm, so our server can withhold a proof but never forge one. In a duel the realm checked every answer itself.
        </p>
        <p className="m-0 text-sm">
          Realm{" "}
          {realmHref ? (
            <a href={realmHref} target="_blank" rel="noopener noreferrer" className="font-mono break-all text-brass hover:underline">
              {cfg.realm}
              <ExternalLink className="ml-1 inline size-3 align-[-1px]" aria-hidden />
            </a>
          ) : (
            <span className="font-mono break-all">{cfg.realm}</span>
          )}
          {cfg.repoUrl && (
            <>
              {" · "}
              <a href={cfg.repoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brass hover:underline">
                Source code
                <ExternalLink className="size-3" aria-hidden />
              </a>
            </>
          )}
        </p>
      </Panel>

      <Panel>
        <h2 className="m-0 font-display text-2xl font-bold">Honest limits</h2>
        <ul className="m-0 grid list-disc gap-2 pl-5 text-sm text-muted">
          {LIMITS.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </Panel>
    </PageShell>
  );
}
