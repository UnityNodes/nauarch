<p align="center">
  <img src="docs/media/hero.jpg" alt="Nauarch, a naval battle on gno.land" width="100%">
</p>

<p align="center">
  <b>Hide your fleet from an AI admiral who learns from the fleets captains reveal against him.</b><br>
  A naval battle on gno.land where the realm referees every shot and neither side can lie.
</p>

<p align="center">
  <a href="https://nauarch.unitynodes.com"><b>Play now</b></a> &nbsp;·&nbsp;
  <a href="https://nauarch.unitynodes.com/fair-play"><b>Trailer and fair play</b></a> &nbsp;·&nbsp;
  <a href="https://gno.land/r/g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4/nauarch/v8"><b>Realm on mainnet</b></a> &nbsp;·&nbsp;
  <a href="https://onyx.testnets.gno.land/r/g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4/nauarch/v8"><b>Realm on testnet</b></a> &nbsp;·&nbsp;
  <a href="#run-it-locally"><b>Run it locally</b></a>
</p>

<p align="center">
  <img alt="gno.land gnoland-1 mainnet" src="https://img.shields.io/badge/gno.land-gnoland--1%20mainnet-0b7285">
  <img alt="gno.land onyx-1 testnet" src="https://img.shields.io/badge/gno.land-onyx--1%20testnet-0b7285">
  <img alt="Realm tests" src="https://img.shields.io/badge/realm%20tests-36%20passing-2f9e44">
  <img alt="Web tests" src="https://img.shields.io/badge/web%20tests-401%20passing-2f9e44">
  <img alt="Agent tests" src="https://img.shields.io/badge/agent%20tests-36%20passing-2f9e44">
  <img alt="MIT license" src="https://img.shields.io/badge/license-MIT-495057">
</p>

---

You hide ten ships. The **Nauarch**, an AI admiral with his own gno.land account, hunts them, first through his three captains and then himself. Every "hit" or "miss" carries a Merkle proof that the realm checks against the board you sealed before the first shot, so he cannot lie about his fleet and you cannot lie about yours.

He also learns. One legal fleet per captain per day, revealed after a battle of 20 shots or more against him, goes into an on-chain map of where captains hide and where they open fire, and his higher captains aim with it. Each of his shots comes with the reason he chose that cell.

<table>
  <tr>
    <td width="50%"><img src="docs/media/heatmap.jpg" alt="The Admiralty heat map over your board"><br><sub><b>He knew where you'd hide.</b> The heat map is built only from fleets proven on chain.</sub></td>
    <td width="50%"><img src="docs/media/admiralty.jpg" alt="The Nauarch explains his shot"><br><sub><b>Every shot has a reason.</b> "Hunting from the Admiralty map, where 31% of captains' fleets sat."</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/media/proofs.jpg" alt="Shots verified on chain"><br><sub><b>He can't cheat.</b> Every answer is a transaction with a Merkle proof; a lie is rejected.</sub></td>
    <td width="50%"><img src="docs/media/tavern.jpg" alt="The open sea and the Gnome Tavern"><br><sub><b>An open sea.</b> Sail the chart, drop by the Gnome Tavern, pick your fight.</sub></td>
  </tr>
</table>

<sub>The stills and the trailer were recorded on an earlier deployment of the realm, whose Admiralty map already held captains' boards. The live realm (`nauarch/v8`) started fresh, so its map fills as battles are fought.</sub>

<sub>The live realm is `nauarch/v8`, on Gno.land mainnet (gnoland-1) and on testnet onyx-1 at the same path. It added the GNOT season prize and keeps gold private to the realm. It is the same code as `nauarch/v7`, which the testnet package checker turned down because its storage deposit cap was set too low. Earlier versions up to `nauarch/v6` stay on onyx with their battles.</sub>

## Try it in two minutes

| Do this | You will see |
|---|---|
| Open [the site](https://nauarch.unitynodes.com) and press **Take command** | On testnet a guest key is made in your browser and the harbour sends it 5 GNOT for fees, so you need no extension or seed phrase. On mainnet you play with your own Adena wallet and pay the fees yourself: Adena approves one 24-hour playing session, a browser key that may only call this realm and spend at most 10 GNOT, so moves need no further popups. |
| Press **Shuffle** or drag ships, then **Set sail** | `ChallengeNauarch` goes on chain with only the Merkle root of your board. Only the cells already shot leave your browser before the end. |
| Fire at a cell | `Fire` is a transaction. The Nauarch answers with `Answer`, carrying the salt and proof for that cell. |
| Watch his first shots | The bubble says why he chose the cell: "hunting from the Admiralty map", "finishing your wounded ship", "he remembers you" or "open-water odds". |
| Finish the battle, open **Verify** | Every shot is listed. Each of the Nauarch's answers the harbour hands over, and his board at the end, is checked again in your browser against his sealed root; anything withheld shows as checked by the realm only. |
| Open **Your fleet** | Claim a free skin, launch your flagship, buy a skin for 1 to 5 GNOT (a testnet guest key starts with 5 GNOT, so the 5 GNOT skin needs Adena or a later top-up). All of them are GRC721 tokens drawn by the realm. |
| Open the realm in gnoweb | The same battles, the Admiralty heat map, the season table and every relic, rendered by `Render()` with SVG. |

## How it works on Gno

```
browser (guest key or Adena)            Nauarch agent (gnomcp)
        │  ChallengeNauarch(root, tier)          │  JoinBattle(root)
        │  Fire(cell)                            │  Answer(cell, hit, salt, proof, next)
        │  Answer(...)                           │  Speak(line)   Reveal(cells, salts)
        ▼                                        ▼
   ┌───────────────────── realm nauarch/v8 ──────────────────────┐
   │ seabed/v0: leaves sha256(index||cell||salt), Merkle root    │
   │ game.gno: turns, deadlines, proofs on every answer          │
   │ fleet.gno: legal fleet check at reveal (1×4, 2×3, 3×2, 4×1) │
   │ nauarch.gno: ladder, escrow, entry, bounty, map intake      │
   │ ledger.gno: heat map, opening shots, captain profiles       │
   │ nft.gno: GRC721 relics   seasons.gno: seasons and bounties  │
   │ render.gno: gnoweb pages with SVG boards                    │
   └─────────────────────────────────────────────────────────────┘
```

- **Hidden information without a trusted server.** Both boards are sealed as Merkle roots before the first shot. An answer that does not match its proof is rejected (`ErrLie`). At the end the boards are opened and checked: the winner must reveal a legal fleet to keep the win, or the win passes to the other side, even if that side's own revealed fleet was illegal. The web client opens a captain's board either way while the game is open, and the Nauarch's agent opens his in every battle, won or lost, so both fleets are checked on chain. Timeouts are enforced in blocks: a side that stops playing loses, or the battle ends unscored before 20 shots.
- **The Nauarch is a player, not the referee.** He has his own address, his own sealed board and the same rules. On testnet his moves are `gno_call`s made through [gnomcp](https://github.com/gnoverse/gno-mcp) v0.13.1 with his agent key, and the agent checks at startup that gnomcp signs as the Nauarch. gnomcp admits mainnet as read-only and holds no agent key there, so on gnoland-1 the agent signs the same calls directly with the Nauarch's own key.
- **He learns from proven boards only.** When a captain reveals a legal fleet after a battle of 20 shots or more against him, it is added to the Admiralty heat map with the captain's first shots (one board per captain per day), and every such board updates that captain's profile in `ledger.gno`. His aim scores cells by where your remaining ships can still fit, then weighs the map and your own habits by who you face: Lieutenant Brack uses neither, Commodore Hale the map, Vice-Admiral Sorn and the Nauarch both. Sorn and the Nauarch also hide their fleets away from where captains fire and open most.
- **Gold is in-game only.** `NAUGOLD` is a GRC20 ledger private to the realm: no transfer call, no registry entry, so it cannot be traded and has no GNOT value. Every captain starts with 100. The Nauarch's side is a ladder of four commanders: Lieutenant Brack, Commodore Hale, Vice-Admiral Sorn and the Nauarch himself, each unlocked by beating the one below. A battle costs an entry into escrow (2 to 10 gold up the ladder, more while his treasury is low, never more than you hold), and any win in a battle that counts pays a bounty of 5% of his treasury, capped at 8, 16, 30 and 50. Duels between captains cost no entry.
- **Relics are a GRC721.** The collection `Nauarch Relics` (`p/nt/grc721`) holds:
  - a flagship bound to its captain, which gains a mast with every rank;
  - ten skins: three free, four unlocked by rank, three sold for GNOT, half to the harbour purse and half to the season prize fund;
  - five battle medals, each linked to the proven battle that won it, and a Smuggler medal for finding the hidden cove;
  - season colours for the top three of every week.

  Relics change how a ship looks and nothing about how it plays.
- **A GNOT prize without stakes.** Nobody stakes GNOT to play. A season's prize is fixed by the owner before the season starts, from a fund fed by deposits and by half of every skin sale, and cannot be changed or withdrawn once the season is on. `PaySeasonPrize`, callable by anyone after the season, splits it 50/30/20 among the top three by prize points: the XP of each win against the Nauarch's side with a fleet the realm proved legal, times the rung. Three such wins are needed, duels and losses earn none, each captain gets ten challenges a day, and unclaimed places return to the fund.
- **Seasons and bounties.** A season is 7 days of 24,000 blocks each. Season XP and duel wins are ranked on chain. Three daily bounties, such as "sink a fleet with at least 45% of shots on target", pay 25 XP and 10 gold from the Nauarch's treasury (the gold only while the treasury holds it) when a win by sinking the fleet, in a battle of 20 shots or more, meets them.
- **Wallets.** On mainnet only Adena signs, once, for an account session (gno v1.9 `MsgCreateSession`) scoped to `vm/exec` on this realm; the browser signs each move with the session key as the captain. On testnet the default is a guest key in the browser, fuelled by the harbour with per-address and per-IP limits. **Connect Adena** signs the same calls through `adena.DoContract`, so relics live in your own wallet.

<p align="center"><img src="docs/media/relics.jpg" alt="A flagship relic" width="70%"></p>

## Check it yourself

| What | Where |
|---|---|
| Realm | [`gno.land/r/g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4/nauarch/v8`](https://onyx.testnets.gno.land/r/g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4/nauarch/v8) |
| Proof package | [`gno.land/p/g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4/seabed/v0`](https://onyx.testnets.gno.land/p/g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4/seabed/v0) |
| gnoweb pages | [battles](https://onyx.testnets.gno.land/r/g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4/nauarch/v8) · [Admiralty map](https://onyx.testnets.gno.land/r/g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4/nauarch/v8:admiralty) · [season](https://onyx.testnets.gno.land/r/g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4/nauarch/v8:season) · [relics](https://onyx.testnets.gno.land/r/g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4/nauarch/v8:relics) · `:battle/<id>` · `:captain/<address>` |
| JSON views | `GameJSON(id)` `HistoryJSON(id)` `PlayerJSON(addr)` `AdmiraltyJSON()` `ProfileJSON(addr)` `RelicsJSON(addr)` `CatalogJSON()` `SeasonJSON(n)` `BountiesJSON(addr)` |
| Fair play | [What the realm guarantees, what it does not, and how to replay any battle from the chain](https://nauarch.unitynodes.com/fair-play) |

## Run it locally

You need the gno v1.8 toolchain (`gno`, `gnokey`, `gnodev`) and Node 22.

**Realm**

```sh
cd gno && gno test ./r/nauarch/ ./p/seabed/
cd gno && gnodev local -paths gno.land/r/g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4/nauarch/v8
```

**Agent and harbour.** The env variables are listed in `ops/agent.env.example`; keys are read from files, never from the repo.

```sh
cd agent && npm ci && npm test && npm start
```

**Web client**

```sh
cd web && npm ci && npm test
VITE_GNO_RPC_URL=http://127.0.0.1:26657 VITE_GNO_CHAIN_ID=dev \
VITE_NAUARCH_REALM=gno.land/r/<deployer>/nauarch/v8 VITE_API_URL=http://localhost:8792 \
VITE_SITE_URL=http://localhost:5173 npm run dev
```

For a local harbour, set `HARBOUR_ORIGINS=http://localhost:5173` and leave `HARBOUR_TRUST_PROXY` unset.

`ops/` has the production setup: a static Caddy site with `/api` proxied to the harbour, a systemd unit for the agent, and `deploy-site.sh`.

**Testnet and mainnet.** One site plays the same realm code on either network, and a switch in the header picks one. Each network has its own agent and harbour: the testnet one on `/api`, the mainnet one on `/mainnet/api` (`ops/nauarch-agent-mainnet.service`, `ops/agent-mainnet.env.example`). `MAINNET_REALM=gno.land/r/<deployer>/nauarch/v8 ops/deploy-site.sh` builds the site with both; without `MAINNET_REALM` there is no switch. Guest keys and saved boards are kept apart per network. If the mainnet package is not enabled yet, the mainnet side says so and sends players to testnet.

## Tests

| Part | Tests | Covers |
|---|---|---|
| Realm | 31 + 5 for `seabed` | full battles with proofs, lying answers, turn and seat rules, fleet legality, timeouts, concessions, the captain ladder, bounty and stake, the ledger, relic claims and payments, soulbound transfers, medals, bounties and season podiums |
| Agent | 36 | the brain, aiming, harbour limits, retry backoff, proofs and duel chat |
| Web | 401 | realm calls, proof verification, Adena, relics, seasons, placement and the network switch |

## Limits, said plainly

- The same realm runs on mainnet (gnoland-1) and testnet (onyx-1). Testnet GNOT has no value. On mainnet there are no guest keys: a key kept in a browser and fuelled with real GNOT could be emptied by anyone, so mainnet captains bring their own Adena wallet.
- On testnet the harbour pays for guest keys, so those players do not hold their own funds. Use Adena for that.
- The Nauarch's agent keeps his board between moves. The realm stops him lying about it, but if the agent goes down he loses on time.
- A captain who plays against their own second account can farm medals and duel wins, and the daily missions a duel meets pay up to 30 gold a day per account from the Nauarch's treasury.

## Roadmap: rewards and sustainability

Nauarch is a game first. Every shot is proven to the realm, so nobody can cheat, including the Nauarch himself. The plan below is about two things: giving good captains something worth winning, and keeping the Nauarch at sea after the hackathon.

### What a battle costs today

Opening a battle on mainnet costs about 1.14 GNOT. Most of that is a storage deposit for the battle's record on chain. After that a move costs about 0.016 GNOT. The setup screen shows the price before you sail, read live from the chain.

### Rewards for skill

- **Season prizes.** A season lasts a week. The three best captains against the Nauarch share a GNOT prize, 50, 30 and 20 percent, once they have at least three wins. The realm holds the prize and anyone can trigger the payout after the season; the first prize will be announced once the next realm version is live.
- **Tournaments.** Weekend brackets where every match is a proven battle and the result is on chain for anyone to check.
- **Bounties on the Nauarch.** A prize that grows until a captain sinks a harder rung of his ladder for the first time.
- **Trophies that stay with you.** Medals, relics and season colours are GRC721 tokens in the captain's own wallet, each medal linked to the battle that won it.

### Keeping the lights on

The Nauarch needs a server, an AI model and gas for his own moves. The plan is to cover that without an entry fee on ordinary battles; captains pay only the chain's own fees for their moves.

- **Cosmetics.** Three ship skins are sold for GNOT. Half of every sale goes to the prize fund, half to running the game.
- **Sponsored seasons.** A Gno.land project funds the prize of a season and the season carries its colours.
- **Tournament share.** Where a tournament has an entry, a small share covers hosting and the rest goes to the prizes. Entries with cash prizes are checked against local rules before they open.

### Bringing captains aboard

- **Try first, for free.** Testnet play needs no wallet at all. Mainnet is for captains who want their battles to count.
- **Duel links.** Challenge a friend with one link in any chat.
- **A weekly table.** The season leaderboard is public in gnoweb, with a weekly post about the winners.
- **Guild battles.** Tournaments between Gno.land communities.

### Next realm version

- Store a battle more compactly, bringing the cost of opening one down to about 0.3 to 0.5 GNOT.
- Count only battles won by sinking the fleet toward the season prize, so a stalled agent can never be farmed.

## Layout

```
gno/p/seabed      Merkle board commitments and proofs
gno/r/nauarch     the realm: game, fleet rules, Nauarch, ledger, relics, seasons, gnoweb pages
agent/            the Nauarch (brain, voice, gnomcp seat) and the harbour HTTP API
web/              React + three.js client
ops/              Caddy, systemd, deploy script
assets/           Blender and terrain scripts that build the ships, islands and harbour
```

## License and credits

MIT. See [LICENSE](LICENSE).

<details>
<summary>Third-party assets and how they were made</summary>

- Ocean, sky and island: [Ultra Water](https://github.com/Humpalumps/Ultra-Water) by Humpalumps, MIT (`web/src/ocean`, with its `LICENSE` and `THIRD_PARTY_NOTICES.md`, also served at `/ULTRA-WATER-LICENSE.txt`).
- Ships: the Dutch ships and the pinnace from [Poly Haven](https://polyhaven.com) (`dutch_ship_medium`, `dutch_ship_large_01`, `dutch_ship_large_02`, `ship_pinnace`), CC0. `assets/ships/normalize_ph.py` turns them bow forward in Blender and adds a pennant for the skin colour, `assets/ships/add_guns.py` runs the barrel of Poly Haven's `cannon_01` (CC0) out of the gun ports (none on the smallest ship, two gilded tiers on the Admiral's flagship), then gltf-transform shrinks them. The Nauarch's black fleet is the same four hulls restyled by `assets/ships/nauarch_livery.py` (tarred hulls, oxblood strakes, blood-red sails).
- Coastal cliffs and rocks, the fort kit, the wooden pier, cannons, barrels, lanterns, crates and the treasure chest: [Poly Haven](https://polyhaven.com) (Smuggler's Cove collection), CC0, optimised with gltf-transform.
- Island relief: every island except the Gnome Tavern and Shipwrights' Yard is shaped from the real elevation of Alicudi, Capri, Lord Howe, Marettimo, Molokini, Montecristo, Moorea, Robinson Crusoe, Salina, Stromboli, Tavolara and Thera (Santorini), read from the [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (Mapzen/Tilezen; SRTM, GMTED2010, ETOPO1 and EU-DEM produced using Copernicus data, see the [attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)). `assets/islands/dem.py` cuts each island out, scales it to 128×128 and writes `web/src/scene/chart/isles.dem.json`.
- Olive trees: [Poly Haven](https://polyhaven.com) `island_tree_01` and `island_tree_02`, CC0; `assets/islands/crown_tree.py` keeps the real trunk and melts the leaves into a shaded crown light enough for a few hundred trees. `assets/islands/build_isles.sh` rebuilds them all.
- Terrain and building textures: Poly Haven (`coast_sand_01`, `aerial_grass_rock`, `aerial_rocks_02`, `cliff_side`, `plastered_stone_wall`, `red_slate_roof_tiles_01`, `thatch_roof_angled`, `old_stone_wall`, `painted_plaster_wall`, `brown_planks_04`), CC0.
- Bar, cottages, keep, lighthouse, the gnome tavern, the shipwrights' yard and the smugglers' hideout: our own, `assets/harbour/build_harbour.py`.
- Garden gnomes, picnic tables, wine barrels, chalkboards, lifebuoys and buoys on the landmark islands: [Poly Haven](https://polyhaven.com) (`garden_gnome`, `wooden_picnic_table`, `wine_barrel_01`, `standing_chalkboard_01`, `lifebuoy`, `ocean_buoy`), CC0, decimated with `assets/polyhaven/decimate.py` and optimised with gltf-transform.
- Fonts: [Archivo](https://github.com/Omnibus-Type/Archivo) by Omnibus-Type, SIL Open Font License 1.1 (`web/public/fonts`, licence in `web/public/fonts/OFL.txt`). The display face, Bespoke Stencil by the Indian Type Foundry, is loaded from [Fontshare](https://www.fontshare.com/fonts/bespoke-stencil) under the ITF Free Font License and is not stored in this repository.
- Sound effects: "Battle at sea" by Thimras on [OpenGameArt](https://opengameart.org/content/battle-at-sea), CC0.
- The soundtrack was generated with AI by the team.

</details>
