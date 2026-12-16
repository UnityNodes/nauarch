import { ArrowLeftRight } from "lucide-react";
import type { ReactNode } from "react";

export interface Live {
  readonly realm: string;
  readonly network: string;
  readonly mainnet: boolean;
  readonly nauarch: string;
  readonly players: number | null;
  readonly games: number | null;
  readonly startGold: string | null;
  readonly baseEntry: string | null;
  readonly threshold: string | null;
  readonly bountyPct: string | null;
  readonly bountyCap: string | null;
  readonly timeoutBlocks: number | null;
  readonly lobbyBlocks: number | null;
  readonly scoredShots: number | null;
  readonly revealBlocks: number | null;
  readonly treasury: string | null;
  readonly entryNow: string | null;
  readonly bountyNow: string | null;
}

interface Section {
  readonly id: string;
  readonly title: string;
  readonly short: string;
  readonly body: ReactNode;
}

const v = (x: string | number | null): string => (x === null ? "…" : String(x));

function Rows({ rows }: { readonly rows: readonly (readonly ReactNode[])[] }) {
  const [head, ...body] = rows;
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="bg-white/5 text-xs tracking-[0.08em] text-muted uppercase">
          <tr>{head?.map((h, i) => <th key={i} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody>
          {body.map((r, i) => (
            <tr key={i} className="border-t border-line align-top">
              {r.map((c, j) => <td key={j} className="px-3 py-2">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Flow() {
  const box = "grid gap-1 rounded-xl border border-line bg-white/5 p-3 text-sm";
  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-center">
      <div className={box}><b>Your browser</b><span className="text-muted">Holds your board, your salts and your key. Signs every move itself.</span></div>
      <ArrowLeftRight aria-hidden className="mx-auto size-4 text-brass max-sm:rotate-90" />
      <div className={box}><b>The Nauarch realm</b><span className="text-muted">Gno code on gno.land. Checks every proof, turn and deadline. Holds the gold.</span></div>
      <ArrowLeftRight aria-hidden className="mx-auto size-4 text-brass max-sm:rotate-90" />
      <div className={box}><b>The Nauarch</b><span className="text-muted">An agent with his own Gno account. Fires, answers with proofs, speaks on chain.</span></div>
    </div>
  );
}

export function sections(l: Live): Section[] {
  return [
    {
      id: "overview",
      title: "Overview",
      short: "Overview",
      body: (
        <>
          <p>Nauarch is a naval battle played against a realm on gno.land. {l.mainnet ? "On mainnet you sign with your own Adena wallet and pay the fees in GNOT; on testnet your browser makes its own key and the harbour sends it a little GNOT for fees, so you never install a wallet." : "Your browser makes its own key and the harbour sends it a little GNOT for fees, so you never install a wallet."} Every shot is a real transaction, and the realm turns away any answer that comes without a proof.</p>
          <p>Your opponents are <b>the Nauarch's side</b>: Lieutenant Brack first, then Commodore Hale, Vice-Admiral Sorn and the admiral himself, all played from his own account on the chain. He studies the boards captains reveal after battles against him, his higher captains aim where captains like to hide, and he says his lines on chain. He sealed his own board before your first shot, so he can't move a ship once the battle starts.</p>
          <p>Live on {l.network}: <b>{v(l.players)}</b> {l.players === 1 ? "captain" : "captains"}, <b>{v(l.games)}</b> {l.games === 1 ? "battle" : "battles"} opened, realm <code>{l.realm}</code>.</p>
        </>
      ),
    },
    {
      id: "quick-start",
      title: "Quick start",
      short: "Quick start",
      body: (
        <ol>
          <li>Open the site and press <b>Take command</b>. {l.mainnet ? "Adena asks you to connect, and the realm enlists you" : "Your browser makes a key, the harbour fuels it, and the realm enlists you"} with {v(l.startGold)} gold on your first move. You land on the sea chart: sail to one of his patrols and press <b>Engage</b>, or press <b>Prepare for battle</b>.</li>
          <li>Place your ships: drag a ship, or tap it and then open water to move it, press <b>Turn</b> (or tap it again) to turn it, or press Shuffle. Once the Admiralty map holds boards, red cells show where captains hid most often. Hide in the cold water.</li>
          <li>Press <b>Set sail</b>, and wait for his opening shot: whoever accepts a battle fires first. Then tap a cell in the fog to fire. A hit lets you fire again.</li>
          <li>When the battle ends, press <b>Verify</b> to re-check the Nauarch's proofs in your browser.</li>
          <li>Between battles, <b>Back to the sea</b> opens the sea chart with the top captains by XP, the Nauarch's patrols and duels with friends.</li>
        </ol>
      ),
    },
    {
      id: "rules",
      title: "Rules of the sea",
      short: "Rules",
      body: (
        <ul>
          <li>Each side has a 10×10 board with one ship of 4 cells, two of 3, three of 2 and four of 1: 20 cells in all.</li>
          <li>Ships are straight lines and never touch, not even at the corners. The realm checks this when the boards are revealed.</li>
          <li>You fire one cell at a time. <b>A hit earns another shot</b>; a miss passes the turn. The rule is the same for the Nauarch and in duels.</li>
          <li>Sink all 20 cells of the enemy fleet to win. Cells around a sunk ship are marked as clear water so you don't waste shots.</li>
          <li>Each move has {v(l.timeoutBlocks)} blocks. Miss the deadline and the other side can claim the battle. You can withdraw a duel invite at any time before it is accepted; after {v(l.lobbyBlocks)} blocks anyone can close it.</li>
          <li>A battle counts for XP, gold and the map only after {v(l.scoredShots)} shots. A shorter one ends without a score and every stake goes back.</li>
          <li><b>Back to the sea</b> in battle asks first, then strikes your colours: after {v(l.scoredShots)} shots the battle counts as lost; before that it ends unscored and your entry comes back.</li>
        </ul>
      ),
    },
    {
      id: "fair-play",
      title: "Fair play: how every shot is proven",
      short: "Proofs",
      body: (
        <>
          <p>Nobody, our server included, can see your board, and nobody can change theirs mid-battle.</p>
          <ol>
            <li><b>Seal.</b> Before the first shot each side sends the realm a Merkle root of its board. Every cell becomes a leaf <code>sha256(index ‖ cell ‖ salt)</code> with a fresh 32-byte salt; the 100 leaves are padded to 128 and hashed into a tree of depth 7. Only the root goes on chain.</li>
            <li><b>Answer.</b> When a shot lands, the defender sends <i>hit</i> or <i>miss</i> with the salt and the Merkle path for that cell. The realm recomputes the root and refuses the answer if it doesn't match.</li>
            <li><b>Reveal.</b> At the end the boards are opened in full: the winner must, within {v(l.revealBlocks)} blocks, and your browser opens yours either way while you have the Play screen or Your fleet open, as does the Nauarch's agent with his. The realm checks each against its root and checks the fleet is legal. A winner with an illegal fleet, or no reveal at all, hands the win to the other side. </li>
            <li><b>Verify.</b> The Verify page reads the battle and his sealed root from the realm, takes the salts and Merkle paths of his answers, and his revealed board, from the harbour, and recomputes each proof in your browser. The harbour can withhold a proof but cannot forge one; a withheld one shows as checked by the realm only.</li>
          </ol>
          <p>Your board stays in your browser. Each answer publishes the salt and path of the one cell that was shot, and the reveal at the end publishes the rest.</p>
        </>
      ),
    },
    {
      id: "nauarch",
      title: "The Nauarch",
      short: "The Nauarch",
      body: (
        <ul>
          <li><b>Who he is:</b> an agent that plays from its own account, <code>{l.nauarch || "…"}</code>. The realm owner appoints that account with <code>SetNauarch</code>; nobody else can take his seat.</li>
          <li><b>What he can't do:</b> see your board, or move his own ships. His root is sealed when he joins, and every answer he gives must prove itself against it, the same as yours.</li>
          <li><b>How he aims:</b> a wounded ship comes first, and he fires along it until it sinks. Otherwise he scores every open cell by how many ways your remaining ships still fit there, then weighs it by the Admiralty map and by where you yourself hid in past battles. How much each counts depends on who you face: Lieutenant Brack ignores both, Commodore Hale reads the map, Vice-Admiral Sorn and the Nauarch read the map and your habits. He never fires next to a sunk ship or diagonally from a hit, where no ship can be.</li>
          <li><b>How he hides:</b> Sorn and the Nauarch place their fleets away from the cells captains fire at most and open with most often.</li>
          <li><b>His voice:</b> one line of at most 240 bytes at the start, when a ship goes down on either side, and at the end of a battle that counts. Each line is a <code>Speak</code> transaction, and the realm accepts it only from his account. The lines come from a built-in logbook unless the server is given a language model; Verify says which one wrote each line.</li>
          <li><b>Deadlines bind him too:</b> if he misses one, you claim the battle with <code>ClaimTimeout</code> like against anyone else.</li>
        </ul>
      ),
    },
    {
      id: "admiralty",
      title: "The Admiralty map",
      short: "Admiralty map",
      body: (
        <>
          <p>The Admiralty map is a heat map of where captains hide their ships. It is built only from boards the realm checked at reveal, which is why the Nauarch can learn from it without trusting anyone.</p>
          <ul>
            <li>A board counts only from a battle against the Nauarch that lasted at least {v(l.scoredShots)} shots and ended with a legal reveal.</li>
            <li>One board per captain per day, so nobody can flood the map to steer him.</li>
            <li>The Nauarch's own board never counts.</li>
            <li>Every new board shifts the map, so his hunt changes as captains play. If most captains start hiding in the corners, he starts searching the corners.</li>
            <li>When his own plan was to hunt from the map, the callout tells you: <i>Hunting from the Admiralty map</i>, with the share of fleets that sat there.</li>
          </ul>
        </>
      ),
    },
    {
      id: "economy",
      title: "Gold and the treasury",
      short: "Gold and treasury",
      body: (
        <>
          <p>Gold (<code>NAUGOLD</code>) is a GRC20 ledger the realm keeps to itself: there is no transfer call and no registry entry, so it cannot be traded and is worth nothing outside the game. Every captain starts with {v(l.startGold)}. The Nauarch keeps a treasury, and prices move with it by formula, with nobody tuning them by hand.</p>
          <Rows
            rows={[
              ["Rule", "Formula", "Right now"],
              ["Entry to fight the Nauarch himself", `${v(l.baseEntry)} gold while the treasury holds ${v(l.threshold)} or more; below that it rises to at most ${l.baseEntry === null ? "…" : Number(l.baseEntry) * 2}`, `${v(l.entryNow)} gold`],
              ["Bounty for beating the Nauarch himself", `${v(l.bountyPct)}% of the treasury, capped at ${v(l.bountyCap)}`, `${v(l.bountyNow)} gold`],
              ["Treasury", "Grows with every lost entry, shrinks with every bounty and daily mission paid", `${v(l.treasury)} gold`],
            ]}
          />
          <ul>
            <li>His three captains cost less and pay less: Lieutenant Brack takes a quarter of his entry, Commodore Hale half, Vice-Admiral Sorn three quarters, rounded down, and their bounties are capped at 8, 16 and 30 gold. Beat each one to unlock the next.</li>
            <li>If you hold less gold than the entry, you put in what you hold.</li>
            <li>Your entry is held by the realm while you fight.</li>
            <li><b>You win a battle that counts</b>, however it ends: your entry comes back plus the bounty.</li>
            <li><b>You lose:</b> your entry goes to his treasury.</li>
            <li><b>Too short to count:</b> your entry comes back, no bounty.</li>
            <li><b>Duels:</b> no entry and no bounty. A duel won by sinking a fleet can still meet the day's missions, which pay from his treasury.</li>
          </ul>
          <p>The Treasury page plots the balance the harbour has sampled since it last started, up to a day back and can simulate 50 battles with the realm's own formulas.</p>
        </>
      ),
    },
    {
      id: "progression",
      title: "Ranks and relics",
      short: "Ranks and relics",
      body: (
        <>
          <p>Your captain earns XP in battles that count: 10 for each hit you land and 100 for a win. A winner who fields an illegal fleet or never reveals loses the battle and earns nothing from it.</p>
          <Rows
            rows={[
              ["Rank", "XP", "Class", "Skin unlocked"],
              ["Ensign", "0", "Cutter", "Brine, Coral, Ghost (starter)"],
              ["Lieutenant", "100", "Sloop", "Night watch"],
              ["Captain", "300", "Frigate", "Gilded"],
              ["Commodore", "700", "Ship of the line", "Storm"],
              ["Admiral", "1,500", "Flagship", "Admiral"],
            ]}
          />
          <p>Your rank lives in the realm. Flagships, skins and medals are GRC721 tokens of one collection, Nauarch Relics, minted by the realm and drawn by its <code>Render()</code> as SVG.</p>
          <ul>
            <li><b>Flagship.</b> Launch it once on Your fleet. It is bound to you and gains a mast with every rank.</li>
            <li><b>Skins.</b> Three are free, four unlock with rank, and Kraken, Ember and Abyss cost 1, 2 and 5 GNOT: half goes to the season prize fund and half to the harbour purse that fuels new captains. Skins can be given to another captain with the realm's <code>GiveRelic</code> call. The one you fly is recorded on chain, so a duel opponent sees it.</li>
            <li><b>Medals.</b> Bounty hunter, Clean water, Sniper, Lighthouse douser and Unbroken line are battle medals: the realm records one when a proven battle that sank a fleet earns it, and its token links back to that battle. The Smuggler medal goes to whoever finds the hidden cove on the chart. Medals are bound to you.</li>
          </ul>
          <p>No relic changes a shot, a proof or a payout.</p>
        </>
      ),
    },
    {
      id: "seasons",
      title: "Seasons, daily missions and the duel league",
      short: "Seasons",
      body: (
        <ul>
          <li>A season lasts 7 days of 24,000 blocks each. Every XP you earn also counts for the season, and the realm keeps the top ten in order.</li>
          <li>When a season closes, its top three can take gold, silver and bronze colours: skins that exist only for that podium and carry the season number.</li>
          <li>Three daily missions are posted each day, chosen by the realm from the day number (the realm calls them bounties). Win a battle of {v(l.scoredShots)} shots or more that sinks a fleet and meets one, and the realm pays 25 XP and 10 gold from the Nauarch's treasury (the gold only while the treasury holds it), once per mission per day.</li>
          <li>The duel league ranks the season by wins against other captains.</li>
          <li><b>GNOT prize.</b> A season can carry a prize in GNOT. Its amount is fixed by the realm owner before the season starts, out of a fund that anyone can add to and that half of every skin sale feeds, and it cannot be changed or withdrawn once the season is on. It is split 50/30/20 among the top three by prize points: the XP of each win against the Nauarch's side with a fleet the realm proved legal, times the rung (1 to 4). A captain needs three such wins. Duels and losses earn no points, you never stake GNOT to play, and each captain can challenge his side ten times a day. After the season anyone can call <code>PaySeasonPrize</code>; a place nobody takes goes back to the fund.</li>
          <li>The season table is on the Captains page and in gnoweb under <code>:season</code>; the day's missions are on the Play screen before a battle.</li>
        </ul>
      ),
    },
    {
      id: "duels",
      title: "Duels with a friend",
      short: "Duels",
      body: (
        <ul>
          <li>Press <b>Duel a friend instead</b> when you place your fleet, or <b>Invite a friend</b> on the chart. Your browser makes a one-off ed25519 key; the realm stores only its public half, and the secret goes in the part of the link after <code>#</code>, which browsers never send to a server.</li>
          <li>Your friend opens the link in any browser, also without a wallet, places a fleet and accepts. Their browser signs their own address with the secret, so a link copied by someone else can't take the seat once your friend has it, and nobody can join without the link.</li>
          <li>Same proofs, same turn rule, same deadlines.</li>
          <li>You can chat during the duel. Each message is signed with your key, and only the two captains can read or write. Chat is kept by the harbour, not on chain.</li>
          <li>No entry and no bounty. Both captains earn XP once the duel reaches {v(l.scoredShots)} shots.</li>
        </ul>
      ),
    },
    {
      id: "accounts",
      title: "Your key and fees",
      short: "Key and fees",
      body: (
        <ul>
          {l.mainnet && <li>On mainnet there is no guest key: you play with your own Adena wallet and pay the fees in GNOT. Adena asks once for a playing session, a key kept in this browser that may only call this realm, for 24 hours and at most 10 GNOT. After that your moves sign themselves without a popup. The guest key described below works only on testnet, where the GNOT is free.</li>}
          <li>The first time you start playing as a guest (Take command, a duel link, or switching back from Adena), the browser makes a secp256k1 key and keeps it in local storage. Its address (<code>g1…</code>) is your captain.</li>
          <li>The harbour sends that address a few GNOT so it can pay fees. It tops you up when you run low, a few times an hour per address, with hourly and daily caps per IP address and a daily cap in total.</li>
          <li>Every move is a <code>MsgCall</code> to the realm, signed by your browser. A guest never sees a fee prompt.</li>
          <li>It's an ordinary Gno account. It holds your fuel, your gold and your relics.{l.mainnet ? " On mainnet the fuel is real GNOT; gold and relics stay inside the game." : " On testnet all of it is worth nothing outside the game."}</li>
          <li>Clearing your browser storage loses the key, and with it the captain.</li>
          <li>Prefer your own wallet? Press <b>Connect Adena</b>. Adena approves one playing session on {l.network}: a key kept in this browser that may only call this realm, for 24 hours and at most 10 GNOT, paid from your own GNOT. Your moves then sign themselves, and your relics live in your wallet. Decline the session and Adena asks for every move instead. Duel chat needs the guest key, so it is off for Adena captains.</li>
        </ul>
      ),
    },
    {
      id: "architecture",
      title: "Architecture",
      short: "Architecture",
      body: (
        <>
          <Flow />
          <ul>
            <li><b>Realm</b> (Gno): battles, Merkle checks, turns and deadlines, the Admiralty map, ranks, the gold token and the treasury. Its <code>Render</code> shows battles and captains as pages on gno.land, and it emits an event for every move.</li>
            <li><b>seabed</b> (Gno package): the Merkle board, its leaf and node hashes and proof checks. The realm imports it; anyone else can too.</li>
            <li><b>The Nauarch</b> (Node): an agent with his own account. It keeps his board, joins challenges, fires, answers with proofs, speaks and reveals.</li>
            <li><b>Harbour</b> (Node, beside the agent): fuel for new keys, the leaderboard, the treasury and Admiralty history, the Nauarch's proofs for the Verify page, and duel chat.</li>
            <li><b>Web</b> (React, three.js, gno-js-client): the 3D sea, the chart, and the Verify page that re-checks everything in your browser.</li>
          </ul>
        </>
      ),
    },
    {
      id: "threats",
      title: "What stops cheating",
      short: "Threat model",
      body: (
        <Rows
          rows={[
            ["Who", "Could try to", "Stopped by"],
            ["Player", "Answer “miss” on a hit", "A Merkle proof with every answer"],
            ["Player", "Place an illegal fleet", "Fleet check when the winner reveals; a cheating winner loses the battle and the stake"],
            ["Player", "Stall forever", "Move and reveal deadlines, ClaimTimeout"],
            ["Player", "Poison the Admiralty map", `Only revealed boards, one per captain per day, at least ${v(l.scoredShots)} shots`],
            ["Player", "Farm gold with short battles", `No score, gold or XP under ${v(l.scoredShots)} shots`],
            ["Player", "Inject text through a nickname", "Letters, digits, space, - and _ only; must start with a letter"],
            ["Our server", "Peek at your board", "Only the cells already shot leave your browser before the reveal"],
            ["Our server", "Move the Nauarch's ships mid-battle", "His root is sealed before the first shot"],
            ["Anyone else", "Put words in his mouth", "Only his account can call Speak; whoever runs his agent holds that key"],
            ["Our server", "Lie on the Verify page", "Your browser recomputes the proofs it is given against the root it reads from the realm; a forged one turns red"],
            ["Anyone", "Take a friend's duel seat", "The joiner signs their own address with the invite secret"],
          ]}
        />
      ),
    },
    {
      id: "faq",
      title: "FAQ",
      short: "FAQ",
      body: (
        <>
          <p><b>Is this real money?</b> {l.mainnet ? <>Gold never is. On {l.network} the GNOT that pays fees and buys skins is real and comes from your own Adena wallet. Testnet stays free.</> : <>No. Everything runs on {l.network}; GNOT and gold here are testnet tokens.</>}</p>
          <p><b>Can the Nauarch see my ships?</b> No. He learns only from boards revealed after finished battles.</p>
          <p><b>Can I see his board?</b> Not until the battle ends. His root is on chain from the start, and his agent opens the board at the end of every battle, won or lost, so his fleet then rises from that root on screen.</p>
          <p><b>I closed the tab mid-battle.</b> Open the site again or press <b>Back to battle</b> on any page; the battle picks up where it was.</p>
          <p><b>Does the Nauarch learn?</b> Yes, from statistics. Every captain's board the realm checks after a battle of {v(l.scoredShots)} shots or more against him is added to the Admiralty map, one per captain per day, and his higher captains weigh its hottest cells. The more captains play, the sharper his first shots get.</p>
          <p><b>Can I read the battles without this site?</b> Yes. The realm renders every battle and captain as a page on gno.land, and anyone can query its JSON views.</p>
          <p><b>Why is a move slow sometimes?</b> Each shot and each answer is a transaction that waits for its block, and the Nauarch has to see your shot before he can answer it.</p>
        </>
      ),
    },
  ];
}
