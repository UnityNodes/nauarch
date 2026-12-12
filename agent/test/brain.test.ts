import { strict as assert } from "node:assert";
import { test } from "node:test";
import { HIT, MISS } from "../src/aim.js";
import { chooseShot, density, hidesWithIntel, hideWeight, type Intel } from "../src/brain.js";

function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 0x1_0000_0000;
  };
}

const blank = (): number[] => new Array<number>(100).fill(0);
const intel = (over: Partial<Intel> = {}): Intel => ({ heat: blank(), boards: 0, profile: null, rank: 2, tier: 3, ...over });

test("the lieutenant ignores the Admiralty map and spreads his fire, the Nauarch does not", () => {
  const heat = blank();
  heat[77] = 9;
  const spread = (tier: number): Set<number> => new Set(Array.from({ length: 40 }, (_, s) => chooseShot(blank(), intel({ heat, boards: 10, tier }), seeded((s + 1) * 2654435761)).cell));
  for (let s = 1; s < 40; s++) assert.notEqual(chooseShot(blank(), intel({ heat, boards: 10, tier: 0 }), seeded(s)).plan, "chart");
  assert.ok(spread(0).size > spread(3).size, `lieutenant ${spread(0).size} vs Nauarch ${spread(3).size}`);
  assert.deepEqual([...spread(3)], [77]);
});

test("only the vice-admiral and the Nauarch hide their fleets with the Admiralty's intel", () => {
  assert.deepEqual([0, 1, 2, 3].map(hidesWithIntel), [false, false, true, true]);
});

test("density favours open water in the middle over the corners", () => {
  const d = density(blank(), [4, 3, 3, 2, 2, 2, 1, 1, 1, 1]);
  assert.ok((d[44] as number) > (d[0] as number));
  const marks = blank();
  marks[44] = MISS;
  assert.equal(density(marks, [4])[44], 0);
});

test("a wounded ship is finished along its line first", () => {
  const marks = blank();
  marks[44] = HIT;
  marks[45] = HIT;
  for (let seed = 1; seed < 20; seed++) {
    const shot = chooseShot(marks, intel(), seeded(seed));
    assert.equal(shot.plan, "finish");
    assert.ok([43, 46].includes(shot.cell), `fired ${shot.cell}`);
  }
});

test("he hunts the Admiralty map's hot water and says how hot it is", () => {
  const heat = blank();
  heat[77] = 9;
  const shot = chooseShot(blank(), intel({ heat, boards: 10 }), seeded(3));
  assert.equal(shot.cell, 77);
  assert.equal(shot.plan, "chart");
  assert.equal(shot.share, 0.9);
});

test("against a seasoned captain he hunts that captain's own habits", () => {
  const hide = blank();
  hide[11] = 4;
  const profile = { hide, boards: 4 };
  const veteran = chooseShot(blank(), intel({ profile, rank: 3 }), seeded(5));
  assert.equal(veteran.cell, 11);
  assert.equal(veteran.plan, "profile");
  assert.equal(veteran.share, 1);
  const novice = chooseShot(blank(), intel({ profile, rank: 0, tier: 1 }), seeded(5));
  assert.notEqual(novice.plan, "profile");
});

test("he never fires at a marked cell, diagonally from a hit or beside a sunk ship", () => {
  const marks = blank();
  marks[0] = HIT;
  marks[1] = HIT;
  marks[2] = HIT;
  marks[3] = HIT;
  marks[4] = MISS;
  marks[55] = HIT;
  for (let seed = 1; seed < 40; seed++) {
    const { cell } = chooseShot(marks, intel(), seeded(seed));
    assert.equal(marks[cell], 0);
    assert.ok(![44, 46, 64, 66, 10, 11, 12, 13, 14].includes(cell), `fired ${cell}`);
  }
});

test("he hides his own fleet away from where captains fire and from this captain's openings", () => {
  const shots = blank();
  shots[0] = 50;
  const opens = blank();
  opens[99] = 5;
  const w = hideWeight(shots, 50, opens, 5);
  assert.ok(w(0) < w(55));
  assert.ok(w(99) < w(55));
  assert.ok(w(0) > 0);
  const flat = hideWeight(blank(), 0, null, 0);
  assert.equal(flat(0), flat(55));
});

test("a captain who ignores the map never reports a shot as hunting from it", () => {
  const heat = new Array(100).fill(9);
  for (let s = 1; s < 60; s++) assert.notEqual(chooseShot(blank(), intel({ heat, boards: 10, tier: 0 }), seeded(s)).plan, "chart");
});
