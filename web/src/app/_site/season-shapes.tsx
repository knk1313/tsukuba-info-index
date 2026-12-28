type Point = readonly [x: number, y: number];
type Disc = readonly [x: number, y: number, r: number];

const n = (value: number) => Math.round(value * 10) / 10;
const at = (x: number, y: number, scale = 1, turn = 0) =>
  `translate(${x} ${y})${turn ? ` rotate(${turn})` : ""}${scale === 1 ? "" : ` scale(${scale})`}`;

export const discs = (list: readonly Disc[]) => list.map(([x, y, r]) => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${n(2 * r)} 0a${r} ${r} 0 1 0 ${n(-2 * r)} 0`).join("");

export const dots = (list: readonly Point[]) => list.map(([x, y]) => `M${n(x)} ${n(y)}h.1`).join("");

const Dots = ({ list, size, fill }: { list: readonly Point[]; size: number; fill: string }) => (
  <path d={dots(list)} stroke={fill} strokeWidth={size} strokeLinecap="round" />
);

export const ring = (count: number, distance: number, offset = -90): Point[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = ((offset + (360 / count) * i) * Math.PI) / 180;
    return [n(distance * Math.cos(angle)), n(distance * Math.sin(angle))];
  });

export const rays = (count: number, from: number, to: number, offset?: number) => {
  const ends = ring(count, to, offset);
  return ring(count, from, offset).map(([x, y], i) => `M${x} ${y}L${ends[i][0]} ${ends[i][1]}`).join("");
};

export function Pine({ x, y, scale = 1, fill = "#2f5a4c", shade = "#24483d" }: { x: number; y: number; scale?: number; fill?: string; shade?: string }) {
  return (
    <g transform={at(x, y, scale)}>
      <path d="M-3 0q-3-18 4-30t-2-30l5-2q7 18 1 32t1 30z" fill="#5b4638" />
      <path d="M-34-26q4-14 20-13 6-9 18-4 12-2 14 9 6 8-6 8h-40q-8 0-6 0z" fill={fill} />
      <path d="M-10-46q0-11 13-11 8-8 18-1 14-1 15 11 1 4-6 4H-6q-5 0-4-3z" fill={shade} />
      <path d="M-20-62q0-12 13-12 9-9 18-1 12 0 12 11 0 4-6 4h-32q-5 0-5-2z" fill={fill} />
    </g>
  );
}

export function Torii({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={at(x, y, scale)} fill="#c8412c">
      <path d="M-28-74h9l-4 74h-10zM19-74h9l5 74h-10zM-41-62h82v7h-82zM-4-76h8v18h-8z" />
      <path d="M-49-81q49 7 98 0l3 8q-52 6-104 0z" />
      <path d="M-55-90q55 9 110 0l1 8q-56 7-112 0z" fill="#33302f" />
      <path d="M-35-5h13v5h-13zM22-5h13v5H22z" fill="#33302f" />
    </g>
  );
}

export function Kite({ x, y, turn = 0 }: { x: number; y: number; turn?: number }) {
  return (
    <g transform={at(x, y, 1, turn)}>
      <path d="M-14 34q-6 14 2 26t-3 26M14 34q6 14-1 26t4 24" fill="none" stroke="#a5563f" strokeWidth="3" strokeLinecap="round" />
      <path d="M0 6q-30 60-110 132" fill="none" stroke="#7f8b90" />
      <path d="M-22-34h44v68h-44z" fill="#fffaf0" />
      <path d="M-22-34h44v15h-44zM-22 19h44v15h-44z" fill="#3a5a7a" />
      <path d={discs([[0, 0, 13]])} fill="#c8412c" />
    </g>
  );
}

export function BareTree({ x, y, scale = 1, color = "#6a5a50" }: { x: number; y: number; scale?: number; color?: string }) {
  return (
    <g transform={at(x, y, scale)} fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round">
      <path d="M0 0V-34" strokeWidth="7" />
      <path d="M0-28L-16-58M0-32L4-66M0-26L20-54" strokeWidth="4" />
      <path d="M-16-58L-30-76M-16-58L-13-84M-9-46L-29-56M4-66L-4-92M4-66L14-90M20-54L25-82M20-54L38-70M11-41L33-48" strokeWidth="2.4" />
      <path d="M-30-76l-9-5M-30-76l0-11M-13-84l-6-9M-13-84l3-11M14-90l-1-9M14-90l8-7M25-82l-3-11M25-82l8-9M38-70l9-2M38-70l5-10M-29-56l-11-2M33-48l12 0" strokeWidth="1.6" />
    </g>
  );
}

export function Birds({ list, color }: { list: readonly Point[]; color: string }) {
  return <path d={list.map(([x, y]) => `M${x - 8} ${y - 3}q6-3 8 3 3-6 9-4`).join("")} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />;
}

export function PlumTree({ x, y, scale = 1, flip = false, fill, heart }: { x: number; y: number; scale?: number; flip?: boolean; fill: string; heart: string }) {
  const large: Point[] = [[-41, -46], [-34, -74], [-13, -73], [4, -86], [30, -58], [45, -71]];
  const small: Point[] = [[-26, -58], [-53, -62], [-20, -92], [12, -67], [23, -85], [49, -50], [19, -43], [-8, -53], [-55, -48], [35, -84]];
  const petals = (centers: readonly Point[], distance: number) =>
    centers.flatMap(([cx, cy], i) => ring(5, distance, -90 + i * 31).map(([px, py]): Point => [cx + px, cy + py]));
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
      <g fill="none" stroke="#584740" strokeLinejoin="bevel" strokeLinecap="round">
        <path d="M2 0L-4-16 4-30-6-44" strokeWidth="8" />
        <path d="M4-30L20-38 28-54M-6-44L-24-50-38-46M-6-44L-12-62" strokeWidth="4.5" />
        <path d="M-38-46L-53-62M-24-50L-34-74M-12-62L-20-92M-12-62L4-88M28-54L22-86M28-54L46-72M20-38L50-50" strokeWidth="2.4" />
      </g>
      <Dots list={petals(large, 5)} size={8.4} fill={fill} />
      <Dots list={petals(small, 3.8)} size={6.4} fill={fill} />
      <Dots list={large} size={5} fill={heart} />
      <Dots list={small} size={3.8} fill={heart} />
    </g>
  );
}

export function CherryTree({ x, y, scale = 1, flip = false }: { x: number; y: number; scale?: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
      <path d={discs([[-44, -48, 20], [-22, -66, 24], [8, -76, 24], [38, -62, 23], [54, -42, 17], [0, -50, 26]])} fill="#eebccb" />
      <path d="M-5 0q3-20-1-32L-28-52l3-3L-1-40 6-60l4 1L6-38 32-50l2 3L10-28Q6-14 9 0z" fill="#6b5248" />
      <path d={discs([[-50, -54, 13], [-30, -74, 16], [-6, -84, 16], [22, -80, 15], [44, -68, 13], [16, -58, 11], [-14, -58, 10], [54, -46, 9], [-34, -44, 8]])} fill="#f9dde4" />
    </g>
  );
}

export function Specks({ list, fill }: { list: readonly (readonly [x: number, y: number, turn: number])[]; fill: string }) {
  return <g fill={fill}>{list.map(([x, y, turn]) => <path key={`${x} ${y}`} transform={at(x, y, 1, turn)} d="M0-4q4 4 0 8q-4-4 0-8" />)}</g>;
}

function Carp({ y, scale, color, pale }: { y: number; scale: number; color: string; pale: string }) {
  return (
    <g transform={at(4, y, scale)}>
      <path d="M0-11q30-6 56 1t38 2l22-11-7 17 9 17-24-10q-16-2-38 5T0 12z" fill={color} />
      <path d="M0-11q9-2 18-2.5 6 12 0 25.5-9 .5-18-1z" fill="#fffaf0" />
      <path d="M4-1.5q5-7 10 0" fill="none" stroke="#33302f" strokeWidth="2.2" strokeLinecap="round" />
      <path d={discs([[13.4, 4.6, 2.6]])} fill="#f2b5a7" />
      <path d="M32-9q6 9 0 19M46-7q6 8 0 16M60-6q5 7 0 13M74-5q4 6 0 11" fill="none" stroke={pale} strokeWidth="3" strokeLinecap="round" />
      <path d="M0-11v23" stroke="#33302f" strokeWidth="2" />
    </g>
  );
}

export function CarpPole({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={at(x, y, scale)}>
      <path d="M-1.5-102h3V0h-3z" fill="#7a6a5c" />
      <path d="M-8-103L8-103M0-111V-95M-5.7-108.7L5.7-97.3M5.7-108.7L-5.7-97.3" stroke="#c99a3a" strokeWidth="2" strokeLinecap="round" />
      <Carp y={-82} scale={1} color="#3a4a58" pale="#8296a5" />
      <Carp y={-55} scale={0.86} color="#c4473a" pale="#eea093" />
      <Carp y={-32} scale={0.7} color="#3f78a8" pale="#a9cbe3" />
    </g>
  );
}

export function Egret({ x, y, scale = 1, flip = false }: { x: number; y: number; scale?: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
      <path d="M-1-13V0M4-13V0" stroke="#4b4f4f" strokeWidth="1.5" />
      <path d="M-16-10Q-6-26 7-24q8 0 6-7-4-6 2-10 6-2 7 3-6 1-4 7 3 14-9 18-12 5-25 3z" fill="#ffffff" />
      <path d="M21-39l11 2.5-11 1.5z" fill="#d6a13a" />
    </g>
  );
}

export function Hydrangea({ x, y, scale = 1, base, light }: { x: number; y: number; scale?: number; base: string; light: string }) {
  const spots: Point[] = [[-10, -11], [2, -15], [12, -8], [-15, 1], [-3, -3], [9, 4], [17, 5], [-9, 11], [3, 14]];
  return (
    <g transform={at(x, y, scale)}>
      <path d="M-14 12q-26-6-34 8 18 16 38 2zM14 12q26-8 36 6-18 18-38 4zM-4 14q-6 18 6 26 12-10 4-26z" fill="#4d7a5f" />
      <path d="M-14 15l-24 5M14 15l26 3" stroke="#7fa58a" strokeWidth="1.5" />
      <path d={discs([[0, 0, 19], [-11, 5, 13], [11, 5, 13], [-9, -9, 12], [9, -9, 12]])} fill={base} />
      <Dots list={spots.flatMap(([sx, sy]) => ring(4, 2.6, -45).map(([px, py]): Point => [sx + px, sy + py]))} size={4.8} fill={light} />
    </g>
  );
}

export function Firework({ x, y, r, color, core }: { x: number; y: number; r: number; color: string; core: string }) {
  return (
    <g transform={at(x, y)} strokeLinecap="round">
      <path d={rays(16, r * 0.6, r * 0.84)} stroke={color} strokeWidth={n(r / 13)} />
      <path d={rays(8, r * 0.18, r * 0.46, -67.5)} stroke={core} strokeWidth={n(r / 11)} />
      <Dots list={ring(16, r)} size={n(r / 7)} fill={color} />
      <Dots list={ring(8, r * 0.52)} size={n(r / 8)} fill={core} />
    </g>
  );
}

export function Lanterns({ list }: { list: readonly (readonly [x: number, y: number, red: boolean])[] }) {
  return list.map(([x, y, red]) => (
    <g key={x} transform={at(x, y)}>
      <path d="M-6-1h12v4H-6zM-6 27h12v4H-6z" fill="#11182c" />
      <path d="M-7 3h14q7 5 7 12t-7 12H-7q-7-5-7-12t7-12z" fill={red ? "#d8503a" : "#f6e3b4"} />
      <path d="M-12 9h24M-14 15h28M-12 21h24" stroke={red ? "#b23a2a" : "#dcbf7e"} strokeWidth="1.5" />
    </g>
  ));
}

export function Pampas({ x, y, scale = 1, flip = false }: { x: number; y: number; scale?: number; flip?: boolean }) {
  const stems = [
    [0, "M0 0Q2-46 14-76", 14, -76, 24],
    [1, "M-4 0Q-10-40-8-64", -8, -64, -2],
    [2, "M5 0Q14-34 34-56", 34, -56, 46],
  ] as const;
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
      <path d="M0 0Q-14-26-34-34Q-16-20-7 0zM4 0Q18-22 46-24Q22-14 12 0zM-2 0Q-10-36-26-54Q-4-34 4 0z" fill="#7d8a55" />
      {stems.map(([key, stem, px, py, turn]) => (
        <g key={key}>
          <path d={stem} fill="none" stroke="#8a7a4c" strokeWidth="2" />
          <path transform={at(px, py, 1, turn)} d="M-1 4Q-9-10-5-28Q-4-18-2-14Q-3-28 3-38Q3-24 4-16Q7-24 13-28Q11-10 2 4z" fill="#fff6e0" stroke="#c9b183" strokeWidth="1" strokeLinejoin="round" />
        </g>
      ))}
    </g>
  );
}

export function Ginkgo({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={at(x, y, scale)}>
      <path d="M-3-20h6V0h-6z" fill="#6b5445" />
      <path d="M0-92Q8-78 14-66 22-56 20-46 28-34 24-22 14-12 0-14-14-12-24-22-28-34-20-46-22-56-14-66-8-78 0-92z" fill="#e3b23c" />
      <path d="M0-92Q8-78 14-66 22-56 20-46 28-34 24-22 14-12 0-14 8-30 4-46 8-66 0-92z" fill="#cf9a2c" />
    </g>
  );
}

export function RoundTree({ x, y, scale = 1, fill, shade, trunk = "#5f473d" }: { x: number; y: number; scale?: number; fill: string; shade: string; trunk?: string }) {
  return (
    <g transform={at(x, y, scale)}>
      <path d="M-3-26h6l2 26h-10z" fill={trunk} />
      <path d={discs([[-20, -36, 16], [0, -54, 22], [20, -36, 17], [0, -36, 18]])} fill={fill} />
      <path d={discs([[24, -32, 11], [10, -30, 11], [12, -56, 10]])} fill={shade} />
    </g>
  );
}

export const MAPLE = "M0-13L3-6 8-9 7-3 14-3 9 2 10 6 3 5 .8 6 1.5 13H-1.5L-.8 6-3 5-10 6-9 2-14-3-7-3-8-9-3-6z";

export function MapleLeaves({ list }: { list: readonly (readonly [x: number, y: number, scale: number, turn: number, fill: string])[] }) {
  return list.map(([x, y, scale, turn, fill]) => <path key={`${x} ${y}`} transform={at(x, y, scale, turn)} d={MAPLE} fill={fill} />);
}

export function Conifer({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={at(x, y, scale)}>
      <path d="M-4-10h8V0h-8z" fill="#3a2f3a" />
      <path d="M0-98L17-66H9L25-38H15L32-8H-32L-15-38H-25L-9-66H-17z" fill="#2f6157" />
      <path d="M0-108l3 7 7 .5-5.5 5 2 7L0-92.5l-6.5 4 2-7-5.5-5 7-.5z" fill="#f7d774" />
      <Dots list={[[-6, -72], [8, -56], [-14, -44], [2, -40], [18, -22], [-22, -14], [-4, -20]]} size={5.2} fill="#f7d774" />
      <Dots list={[[5, -78], [-6, -56], [14, -42], [-14, -26], [8, -14]]} size={4.8} fill="#f3a08c" />
      <Dots list={[[0, -64], [-8, -34], [10, -30], [-10, -12], [24, -12]]} size={4} fill="#cfe6f5" />
    </g>
  );
}

export function LitTree({ x, y, scale = 1, light }: { x: number; y: number; scale?: number; light: string }) {
  const lights: Point[] = [
    [0, -18], [1, -30], [-8, -42], [-14, -54], [-22, -66], [-30, -77], [-15, -70], [-13, -84], [3, -48], [4, -62],
    [-1, -76], [-4, -92], [10, -78], [14, -91], [11, -42], [19, -53], [22, -68], [26, -82], [30, -62], [39, -71],
    [24, -46], [35, -48], [-20, -51], [-31, -57], [-39, -81], [45, -58], [-40, -66], [33, -92], [4, -100], [-22, -94],
  ];
  return (
    <>
      <BareTree x={x} y={y} scale={scale} color="#4c4763" />
      <g transform={at(x, y, scale)}>
        <Dots list={lights} size={4.6} fill={light} />
      </g>
    </>
  );
}
