export type MoodName = "squall" | "sunbreak" | "gale" | "nightfall";

export interface Mood {
  readonly sky: readonly [string, string, string];
  readonly cloud: string;
  readonly deep: string;
  readonly shallow: string;
  readonly crest: string;
  readonly foam: string;
  readonly fog: string;
  readonly hemiSky: string;
  readonly hemiGround: string;
  readonly hemi: number;
  readonly sun: string;
  readonly sunPower: number;
  readonly sunAt: readonly [number, number, number];
}

export const MOODS: Readonly<Record<MoodName, Mood>> = {
  squall: {
    sky: ["#26323d", "#56646b", "#8a9696"],
    cloud: "#3a4750",
    deep: "#0b2630",
    shallow: "#1d5a60",
    crest: "#3fa59c",
    foam: "#eef3ec",
    fog: "#5c6c70",
    hemiSky: "#d4e0e0",
    hemiGround: "#143640",
    hemi: 1.25,
    sun: "#f6e7c2",
    sunPower: 2.5,
    sunAt: [-14, 22, 12],
  },
  sunbreak: {
    sky: ["#222d38", "#66675e", "#d9bd86"],
    cloud: "#3b4248",
    deep: "#0e2c36",
    shallow: "#296566",
    crest: "#5cb59b",
    foam: "#fbf2dc",
    fog: "#7c7464",
    hemiSky: "#f2deb8",
    hemiGround: "#183c42",
    hemi: 1.25,
    sun: "#ffcd85",
    sunPower: 3.1,
    sunAt: [-24, 10, 4],
  },
  gale: {
    sky: ["#131b25", "#36424d", "#66727a"],
    cloud: "#252f38",
    deep: "#081b24",
    shallow: "#164550",
    crest: "#2f8c8a",
    foam: "#e2ebe8",
    fog: "#3d494f",
    hemiSky: "#c1ced4",
    hemiGround: "#0e2a31",
    hemi: 1.2,
    sun: "#dfe7ee",
    sunPower: 2.2,
    sunAt: [14, 14, -8],
  },
  nightfall: {
    sky: ["#0c111a", "#262f46", "#7a6474"],
    cloud: "#1b2131",
    deep: "#07141e",
    shallow: "#173a52",
    crest: "#3a7aa0",
    foam: "#dde1ec",
    fog: "#323548",
    hemiSky: "#b3bcde",
    hemiGround: "#0b1c2a",
    hemi: 1.15,
    sun: "#ffb48c",
    sunPower: 2.4,
    sunAt: [14, 6, -12],
  },
};
