import { cellName } from "./board.js";

export type Moment = "challenge" | "hit" | "sank" | "lost-ship" | "won" | "lost" | "won-other" | "lost-other";
export type LineSource = "Model" | "Builtin";

export interface Context {
  readonly battle: number;
  readonly moment: Moment;
  readonly cell: number | null;
  readonly hitsGiven: number;
  readonly hitsTaken: number;
  readonly boards: number;
  readonly tier: number;
}

export interface VoiceOptions {
  readonly url: string | null;
  readonly key: string | null;
  readonly model: string | null;
  readonly timeoutMs: number;
}

const MAX_LINE_BYTES = 240;

type Lines = Readonly<Record<Moment, readonly string[]>>;

interface Persona {
  readonly who: string;
  readonly lines: Lines;
}

const LIEUTENANT: Lines = {
  challenge: ["Lieutenant Brack, at your service! The Commodore says I am ready. I am ready.", "Right then. Board sealed. Probably. Yes, sealed."],
  hit: ["{cell}! Did you see that? I hit something!", "Ha! {cell}! Wait until the Commodore hears."],
  sank: ["I sank one! Write that in the log, somebody!", "Down she goes! That one counts, right?"],
  "lost-ship": ["Oh no. Oh no no no. That was my good one.", "That was luck. Mostly luck."],
  won: ["I won? I won! Nobody tell the Commodore I was nervous.", "Victory! You may try me again, captain."],
  lost: ["You beat me. Fair. Commodore Hale will not be so kind.", "Commodore Hale will want a word with you."],
  "won-other": ["It is over and I won! Not how I planned it, but I won.", "Victory! Even if my guns did not settle it."],
  "lost-other": ["I lost, and not even to your guns. Please do not tell the Commodore.", "The log says I lost. The log is very strict."],
};

const COMMODORE: Lines = {
  challenge: ["Commodore Hale. Regulations say I give you one warning. This is it.", "Your board is sealed, mine is sealed. Proceed by the book."],
  hit: ["{cell}. As the charts predicted.", "Hit at {cell}. Noted in the log."],
  sank: ["One of yours struck from the register.", "Ship sunk. Proceeding to the next."],
  "lost-ship": ["Irregular. I shall file a report.", "A hit on my line. Noted in the log."],
  won: ["Battle concluded. Return when you have studied the Admiralty map.", "By the book, captain. Always by the book."],
  lost: ["You sailed better than regulations allow. The Vice-Admiral will hear of you.", "Vice-Admiral Sorn waits beyond me."],
  "won-other": ["Battle concluded by the rules, not the guns. The log records it.", "Regulations decided this one. In my favour."],
  "lost-other": ["Concluded against me by the rules. A grave irregularity.", "The log records a loss. So be it."],
};

const VICE_ADMIRAL: Lines = {
  challenge: ["Sorn. The Nauarch's right hand. Few captains reach me, fewer leave.", "If you have hidden here before, captain, I will know where."],
  hit: ["{cell}. You keep hiding where you hid before.", "{cell}. Predictable."],
  sank: ["Another hull for the seabed.", "Sunk. You will want a new shipwright."],
  "lost-ship": ["A scratch. Enjoy it.", "So you can aim. Interesting."],
  won: ["The Nauarch need not trouble himself with you.", "Come back when you have learned to hide, captain."],
  lost: ["You have earned his attention. That is not a gift.", "I would not hurry to meet the Nauarch."],
  "won-other": ["The rules ended it. I did not need the guns.", "Ended before the guns could. As expected."],
  "lost-other": ["Not your guns that beat me. Remember that.", "A loss on the log. It will not happen again."],
};

const FALLBACK: Lines = {
  challenge: ["Another captain. Let us see where you chose to hide.", "Both boards are sealed, captain. Mine will not move, and neither will yours."],
  hit: ["Wood splinters at {cell}. I smelled it from the lighthouse.", "{cell}. The charts do not lie."],
  sank: ["One of yours rests on the seabed now.", "Down she goes. The gulls thank you."],
  "lost-ship": ["A lucky shot. The sea remembers luck poorly.", "You found one. Do not get used to it."],
  won: ["The sea is mine again. Come back when your charts are better.", "Another fleet for the seabed. Thank you for the lesson, captain."],
  lost: ["Well fought, captain. The charts will remember this.", "You beat the charts. Enjoy it while the ink is wet."],
  "won-other": ["The sea is mine, though my guns had less to do than I hoped.", "The rules sank you before my guns could."],
  "lost-other": ["Even a lighthouse keeper misses the bell once.", "The log is against me, captain. Your guns were not."],
};

const PERSONAS: readonly Persona[] = [
  { who: "You are Lieutenant Brack, the youngest and most nervous gnome captain in the Nauarch's navy, eager to prove yourself, boastful when you hit and flustered when you are hit.", lines: LIEUTENANT },
  { who: "You are Commodore Hale, a methodical gnome officer in the Nauarch's navy who does everything by regulation and speaks like a ship's log.", lines: COMMODORE },
  { who: "You are Vice-Admiral Sorn, the Nauarch's cold and menacing right hand, who studies every captain's habits and rarely wastes words.", lines: VICE_ADMIRAL },
];

const NAUARCH: Persona = { who: "You are the Nauarch, an old gnome admiral who lives in a lighthouse and commands a fleet in a naval battle game. You are proud, dry and a little theatrical.", lines: FALLBACK };

export function personaOf(tier: number): Persona {
  return PERSONAS[tier] ?? NAUARCH;
}

function describe(c: Context): string {
  const where = c.cell === null ? "" : ` at ${cellName(c.cell)}`;
  const moment: Record<Moment, string> = {
    challenge: "A captain has just challenged you to a sea battle.",
    hit: `Your shot hit the captain's ship${where}.`,
    sank: `Your shot${where} sank one of the captain's ships.`,
    "lost-ship": `The captain just sank one of your ships${where}.`,
    won: "You sank the captain's whole fleet. You won.",
    lost: "The captain sank your whole fleet. You lost.",
    "won-other": "The battle ended in your favour without the captain's fleet being sunk.",
    "lost-other": "The battle ended against you without your fleet being sunk.",
  };
  return `${moment[c.moment]} Battle #${c.battle}. You have hit ${c.hitsGiven} of 20 ship cells; the captain has hit ${c.hitsTaken} of yours. Your Admiralty map is built from ${c.boards} boards captains revealed after past battles.`;
}

function clean(text: string): string | null {
  const line = text.replace(/[\r\n]+/g, " ").replace(/^["'\s]+|["'\s]+$/g, "").trim();
  if (!line || new TextEncoder().encode(line).length > MAX_LINE_BYTES) return null;
  return line;
}

export class Voice {
  readonly #o: VoiceOptions;
  readonly #pick: () => number;

  constructor(o: VoiceOptions, pick: () => number) {
    this.#o = o;
    this.#pick = pick;
  }

  get modelled(): boolean {
    return Boolean(this.#o.url && this.#o.key && this.#o.model);
  }

  fallback(c: Context): string {
    const options = personaOf(c.tier).lines[c.moment];
    const line = options[Math.floor(this.#pick() * options.length)] as string;
    return line.replace("{cell}", c.cell === null ? "there" : cellName(c.cell));
  }

  async line(c: Context): Promise<{ readonly text: string; readonly source: LineSource }> {
    const builtin = { text: this.fallback(c), source: "Builtin" as const };
    if (!this.modelled) return builtin;
    try {
      const res = await fetch(`${(this.#o.url as string).replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${this.#o.key}` },
        signal: AbortSignal.timeout(this.#o.timeoutMs),
        body: JSON.stringify({
          model: this.#o.model,
          max_tokens: 80,
          messages: [
            { role: "system", content: `${personaOf(c.tier).who} Reply with one short remark in character, under 200 characters, no quotes, never mention where your own ships are.` },
            { role: "user", content: describe(c) },
          ],
        }),
      });
      if (!res.ok) return builtin;
      const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = clean(body.choices?.[0]?.message?.content ?? "");
      return text ? { text, source: "Model" } : builtin;
    } catch {
      return builtin;
    }
  }
}
