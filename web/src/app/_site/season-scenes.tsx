import type { ReactNode } from "react";
import type { SeasonLookSlug } from "@/lib/seasons/looks";
import {
  BareTree, Birds, CarpPole, CherryTree, Conifer, Egret, Firework, Ginkgo, Hydrangea, Kite, Lanterns, LitTree, MapleLeaves, Pampas, Pine, PlumTree, RoundTree, Specks, Torii, discs,
} from "./season-shapes";

export interface SeasonArt {
  sky?: ReactNode;
  behind?: ReactNode;
  front: ReactNode;
  wide?: ReactNode;
}

const n = (value: number) => Math.round(value);

const HILLS = "M0 206q40-10 86-5t90-3 88 4 70-1 90 3 92-3 96 4 88-4 92 2 90-6 100 0 70-5 140 2v40H0z";
const GROUND = "M0 220q160-8 330-3t360-2 342 2v26H0z";
const Land = ({ hills, ground }: { hills: string; ground: string }) => (
  <>
    <path d={HILLS} fill={hills} />
    <path d={GROUND} fill={ground} />
  </>
);

const Paddy = ({ far, water, reflection }: { far: string; water: string; reflection: string }) => (
  <>
    <path d="M0 196q50-9 110-4t120-3 110 4 120-3 130 3 130-3 120 2 192-3v14H0z" fill={far} />
    <path d="M0 200h1032v40H0z" fill={water} />
    <path d="M430 200q60 5 80 15l50 14 20-5 42 6 20-6 60-6q70-10 110-18z" fill={reflection} />
  </>
);

const Seedlings = ({ color }: { color: string }) => (
  <path
    d={[
      ...Array.from({ length: 44 }, (_, i) => `M${8 + i * 24} 219l-2-5m2 5l2-5`),
      ...Array.from({ length: 34 }, (_, i) => `M${2 + i * 31} 233l-3-8m3 8v-9m0 9l3-8`),
    ].join("")}
    stroke={color}
    strokeWidth="1.8"
    strokeLinecap="round"
    fill="none"
  />
);

export const SEASON_ART: Record<SeasonLookSlug, SeasonArt> = {
  newyear: {
    behind: <path d={discs([[722, 150, 27]])} fill="#dc4f33" />,
    front: (
      <>
        <Land hills="#6f8c82" ground="#dcc79c" />
        <Pine x={322} y={226} scale={0.95} />
        <Torii x={412} y={228} scale={0.98} />
        <Pine x={492} y={226} scale={0.72} />
        <Pine x={742} y={230} scale={0.92} />
        <Pine x={120} y={228} scale={1.05} />
        <Pine x={206} y={224} scale={0.7} />
        <Pine x={962} y={230} scale={1.05} />
      </>
    ),
    wide: <Kite x={890} y={98} turn={12} />,
  },
  winter: {
    front: (
      <>
        <path d="M560 126L580 138 574 147 566 141 560 152 553 143 546 148 538 141 547 133zM622 124L632 129 641 135 652 137 646 146 636 141 629 152 620 142 611 149 604 140 596 143 590 137 596 135 610 129z" fill="#ffffff" />
        <Land hills="#8b9a8d" ground="#d8cba9" />
        <BareTree x={330} y={226} scale={0.98} />
        <BareTree x={404} y={224} scale={0.62} color="#85766b" />
        <BareTree x={738} y={228} scale={0.95} />
        <BareTree x={96} y={226} scale={1.02} />
        <BareTree x={192} y={224} scale={0.7} color="#85766b" />
        <BareTree x={936} y={228} scale={1.05} />
      </>
    ),
    wide: <Birds list={[[838, 92], [862, 84], [888, 78], [882, 98], [908, 88]]} color="#5a6b78" />,
  },
  ume: {
    front: (
      <>
        <Land hills="#8a9c82" ground="#c3bf95" />
        <PlumTree x={348} y={228} scale={1.02} fill="#d6607b" heart="#f6d6a0" />
        <PlumTree x={452} y={224} scale={0.66} flip fill="#fffdf8" heart="#d9a441" />
        <PlumTree x={728} y={230} scale={1.04} flip fill="#fffdf8" heart="#d9a441" />
        <PlumTree x={90} y={228} scale={1.02} fill="#fffdf8" heart="#d9a441" />
        <PlumTree x={194} y={226} scale={0.8} flip fill="#d6607b" heart="#f6d6a0" />
        <PlumTree x={866} y={226} scale={0.8} fill="#d6607b" heart="#f6d6a0" />
        <PlumTree x={972} y={230} scale={1.02} fill="#e8a3b1" heart="#f6e3b4" />
      </>
    ),
  },
  sakura: {
    front: (
      <>
        <path d={HILLS} fill="#8fae8c" />
        <path d="M0 214q160-7 330-3t360-2 342 2v32H0z" fill="#e9cf5e" />
        <path d="M0 227q160-6 330-2t360-2 342 2v18H0z" fill="#86a867" />
        <CherryTree x={330} y={226} scale={1.02} />
        <CherryTree x={452} y={222} scale={0.62} flip />
        <CherryTree x={742} y={228} scale={1.04} flip />
        <CherryTree x={74} y={228} scale={1.04} />
        <CherryTree x={188} y={224} scale={0.82} flip />
        <CherryTree x={868} y={224} scale={0.84} />
        <CherryTree x={982} y={230} scale={1.06} />
        <Specks list={[[420, 150, 30], [500, 176, 70], [546, 206, 20], [612, 218, 110], [650, 190, 50], [676, 160, 140], [470, 212, 80], [586, 184, 10]]} fill="#f6cfd9" />
      </>
    ),
  },
  koinobori: {
    front: (
      <>
        <Paddy far="#5f9468" water="#bfdde2" reflection="#a5cbbf" />
        <Seedlings color="#6fa35a" />
        <path d="M0 236h1032v4H0z" fill="#86a867" />
        <CarpPole x={318} y={236} scale={1.06} />
        <RoundTree x={748} y={214} scale={0.86} fill="#79ad63" shade="#659a55" />
        <RoundTree x={704} y={210} scale={0.52} fill="#8fbd72" shade="#79ad63" />
        <RoundTree x={82} y={214} scale={0.9} fill="#79ad63" shade="#659a55" />
        <RoundTree x={146} y={210} scale={0.62} fill="#8fbd72" shade="#79ad63" />
        <CarpPole x={848} y={236} scale={0.8} />
        <RoundTree x={990} y={212} scale={0.8} fill="#79ad63" shade="#659a55" />
      </>
    ),
  },
  taue: {
    front: (
      <>
        <Paddy far="#5f9468" water="#bfdde2" reflection="#9fc7b6" />
        <Seedlings color="#5f9a52" />
        <RoundTree x={300} y={210} scale={0.92} fill="#79ad63" shade="#659a55" />
        <RoundTree x={362} y={206} scale={0.6} fill="#8fbd72" shade="#79ad63" />
        <Egret x={452} y={222} scale={1.15} />
        <Egret x={700} y={230} scale={1.45} flip />
        <RoundTree x={96} y={210} scale={0.95} fill="#8fbd72" shade="#79ad63" />
        <RoundTree x={952} y={210} scale={0.95} fill="#79ad63" shade="#659a55" />
        <Egret x={190} y={228} scale={1.3} />
      </>
    ),
  },
  tsuyu: {
    sky: (
      <path
        d={Array.from({ length: 72 }, (_, i) => `M${n(((i * 0.618034) % 1) * 1032)} ${n((i / 72) * 200)}l-4 ${16 + ((i * 5) % 12)}`).join("")}
        stroke="#ecf2f4"
        strokeWidth="2"
        strokeLinecap="round"
      />
    ),
    front: (
      <>
        <path d="M372 182q40-12 80-10t78-2 90 3 110-4 90 3 100-2 112 2v12q-60 5-120 1t-112 1-110 3-110-3-90 3-118-7z" fill="#dfe7ea" />
        <Land hills="#7f998f" ground="#5f8570" />
        <Hydrangea x={300} y={204} scale={1.08} base="#6f86c6" light="#b4c2ea" />
        <Hydrangea x={362} y={214} scale={0.86} base="#9a7fc0" light="#cfbde6" />
        <Hydrangea x={424} y={220} scale={0.72} base="#7fa3d2" light="#c4d9f0" />
        <Hydrangea x={668} y={220} scale={0.76} base="#c78bb2" light="#ecc9de" />
        <Hydrangea x={734} y={206} scale={1.1} base="#7f7fc6" light="#c0c0ec" />
        <Hydrangea x={60} y={206} scale={1.1} base="#9a7fc0" light="#cfbde6" />
        <Hydrangea x={136} y={214} scale={0.9} base="#7fa3d2" light="#c4d9f0" />
        <Hydrangea x={204} y={220} scale={0.74} base="#c78bb2" light="#ecc9de" />
        <Hydrangea x={820} y={214} scale={0.88} base="#7fa3d2" light="#c4d9f0" />
        <Hydrangea x={900} y={206} scale={1.06} base="#c78bb2" light="#ecc9de" />
        <Hydrangea x={984} y={210} scale={1} base="#6f86c6" light="#b4c2ea" />
      </>
    ),
  },
  natsumatsuri: {
    front: (
      <>
        <Firework x={728} y={154} r={31} color="#f4b95a" core="#f08a72" />
        <Firework x={420} y={152} r={29} color="#8fc3dd" core="#f5e3a8" />
        <Land hills="#18233f" ground="#111a31" />
        <path d="M0 186Q80 210 160 190T330 188 500 190 670 190 840 190 1032 186" fill="none" stroke="#0d1426" strokeWidth="2" />
        <Lanterns list={[[40, 194, true], [84, 199, false], [128, 196, true], [200, 187, false], [244, 187, true], [288, 191, false], [348, 189, true], [392, 192, false], [436, 194, true], [480, 192, false], [536, 185, true], [580, 183, false], [624, 185, true], [668, 189, false], [712, 193, true], [756, 194, false], [808, 191, true], [856, 188, false], [904, 184, true], [952, 184, false], [1000, 185, true]]} />
      </>
    ),
    wide: (
      <>
        <Firework x={862} y={112} r={44} color="#f7d98a" core="#f08a72" />
        <Firework x={968} y={98} r={30} color="#8fc3dd" core="#f5e3a8" />
      </>
    ),
  },
  autumn: {
    behind: <path d={discs([[728, 150, 28]])} fill="#fffaea" />,
    front: (
      <>
        <path d={HILLS} fill="#7f8c6c" />
        <path d="M0 212q160-7 330-3t360-2 342 2v32H0z" fill="#dba83f" />
        <path d="M0 222q160-6 330-2t360-2 342 2M0 232q160-6 330-2t360-2 342 2" fill="none" stroke="#c08c2c" strokeWidth="2" />
        <Pampas x={312} y={238} scale={1.02} />
        <Pampas x={372} y={240} scale={0.8} />
        <Pampas x={756} y={240} scale={0.7} flip />
        <Pampas x={70} y={238} scale={1.04} />
        <Pampas x={148} y={240} scale={0.84} />
        <Pampas x={960} y={238} scale={1.04} flip />
        <Pampas x={888} y={240} scale={0.8} flip />
      </>
    ),
  },
  koyo: {
    front: (
      <>
        <path d={HILLS} fill="#c07a45" />
        <path d={GROUND} fill="#d9b66a" />
        <RoundTree x={300} y={226} scale={1.24} fill="#c2492f" shade="#a83c27" />
        <RoundTree x={384} y={224} scale={0.9} fill="#dd7f3b" shade="#c86c2e" />
        <Ginkgo x={690} y={226} scale={0.84} />
        <Ginkgo x={742} y={230} scale={1.12} />
        <Ginkgo x={58} y={228} scale={1.1} />
        <Ginkgo x={122} y={226} scale={0.9} />
        <Ginkgo x={180} y={224} scale={0.74} />
        <RoundTree x={836} y={226} scale={1} fill="#dd7f3b" shade="#c86c2e" />
        <RoundTree x={936} y={228} scale={1.3} fill="#c2492f" shade="#a83c27" />
        <MapleLeaves list={[[470, 160, 0.8, 20, "#c2492f"], [520, 206, 0.7, 80, "#dd7f3b"], [600, 200, 0.8, -30, "#c2492f"], [444, 208, 0.7, 140, "#c2492f"], [648, 184, 0.6, 50, "#dd7f3b"]]} />
      </>
    ),
  },
  illumination: {
    front: (
      <>
        <path d={HILLS} fill="#131b36" />
        <path d={GROUND} fill="#2c3a63" />
        <Conifer x={322} y={230} scale={0.98} />
        <LitTree x={420} y={226} scale={0.84} light="#f7d774" />
        <LitTree x={734} y={228} scale={1} light="#cfe6f5" />
        <LitTree x={200} y={226} scale={0.9} light="#cfe6f5" />
        <LitTree x={96} y={228} scale={1.02} light="#f7d774" />
        <Conifer x={852} y={228} scale={0.86} />
        <LitTree x={960} y={228} scale={1.04} light="#f7d774" />
      </>
    ),
    wide: <path d={discs([[798, 84, 1.6], [838, 112, 1.3], [880, 78, 1.8], [926, 104, 1.4], [968, 74, 1.4], [1006, 96, 1.7]])} fill="#e8eefb" />,
  },
};
