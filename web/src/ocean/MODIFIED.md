# Changes from upstream Ultra Water

Nauarch vendors Ultra Water (see UPSTREAM and LICENSE) and changes:

- `scene/islandHeight.js`: the demo island is replaced by the game's own world, "Brine Reach": a basalt headland, sea stacks and deep water round the battle.
- `scene/terrain.js`: terrain palette changed to shingle, basalt and heather.
- `.d.ts` files added next to the modules Nauarch imports from TypeScript.
- `scene/islandHeight.js`: the height function, terrain size and mesh density can be swapped per scene (`setIslandShape`), so the chart and the battle use different worlds.
- `scene/terrain.js`: mesh density read from `TERRAIN_SEGMENTS`.
- `scene/terrain.js`: optional photo textures for sand, grass, rock and cliff (`detail`, triplanar on steep faces) and an option to leave out the procedural shore rocks.
