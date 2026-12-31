import type { ReactNode } from "react";
import { MAPLE, discs, dots, rays, ring } from "./scene-shapes";
import "./SeasonMark.css";

const MARKS: Record<string, ReactNode> = {
  newyear: (
    <>
      <path d="M6.5 9.5h2.4l-.6 11.5H5.7zM15.1 9.5h2.4l.8 11.5h-2.6zM4.5 12.5h15v2h-15zM11 8.5h2v4.5h-2z" fill="#c8412c" />
      <path d="M2.5 6.5q9.5 1.5 19 0l.4 3q-9.9 1.4-19.8 0z" fill="#c8412c" />
      <path d="M1.5 4q10.5 1.8 21 0l.3 2.6q-10.8 1.7-21.6 0z" fill="#33302f" />
    </>
  ),
  dezomeshiki: (
    <>
      <path d="M2 11h12.5V8.5H19q1 0 1.5 1l1.5 3.5V18H2z" fill="#c8412c" />
      <path d="M16.5 10h2.2l1.5 3h-3.7z" fill="#dcebf3" />
      <path d="M2 7l12-1.2M2 10l12-1.2M4 6.8v3M7 6.5v3M10 6.2v3M13 5.9v3" stroke="#6f7f89" strokeWidth="1.2" />
      <path d="M2 14.5h12" stroke="#ffffff" strokeWidth="1.3" />
      <path d={discs([[7, 18, 2.6], [17, 18, 2.6]])} fill="#33302f" />
      <path d={discs([[7, 18, 1], [17, 18, 1]])} fill="#dce0e3" />
    </>
  ),
  dondoyaki: (
    <>
      <path d="M12 1.5q1 4 4 6.5t2.5 6.5q-.5 4.5-6.5 4.5t-6.5-5q0-3 2.5-5 .3 2 1.5 2.5Q9.5 6 12 1.5z" fill="#dd6b35" />
      <path d="M12.3 9q.4 2.5 2 4t.7 3.5q-1 2.5-3 2.5-3 0-3.2-2.8 0-1.7 1.4-3 .4 1 1 1.2-.2-3 1.1-5.4z" fill="#f4c25a" />
      <path d="M4 18.5l16 3M20 18.5l-16 3" stroke="#6b5445" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  illumination: (
    <>
      <path d="M1.5 5q5 4.5 10.5 4.5T22.5 5" fill="none" stroke="#4d5a66" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M4.5 7.2l-.4 1.8M12 9.5v1.6M19.5 7.2l.4 1.8" stroke="#4d5a66" strokeWidth="2.6" />
      <path d="M4 9.2q3.2 1.8 2.3 5.4-1.2 2.8-3.4 2.3-2.2-.8-2.2-3.6.3-3 3.3-4.1z" fill="#e3b23c" />
      <path d="M12 11q3 2.2 2.9 5.2-.6 2.8-2.9 2.8t-2.9-2.8Q9 13.2 12 11z" fill="#c8412c" />
      <path d="M20 9.2q-3.2 1.8-2.3 5.4 1.2 2.8 3.4 2.3 2.2-.8 2.2-3.6-.3-3-3.3-4.1z" fill="#3f78a8" />
    </>
  ),
  setsubun: (
    <>
      <path d={dots([[7.5, 9], [12, 7], [16.5, 9], [9.8, 10], [14.2, 10]])} stroke="#e0b765" strokeWidth="4.4" strokeLinecap="round" />
      <path d="M2.5 10.5h19V21h-19z" fill="#c9a06c" />
      <path d="M2.5 10.5h19v1.8h-19z" fill="#e2c193" />
      <path d="M2.5 14h2.5v2.3H2.5zM2.5 18.5h2.5V21H2.5zM19 14h2.5v2.3H19zM19 18.5h2.5V21H19z" fill="#a87f4e" />
    </>
  ),
  hinamatsuri: (
    <>
      <path d="M12 9.5l10 5.5-10 5.5L2 15z" fill="#7fae7a" />
      <path d="M12 6.5L22 12v3l-10 5.5L2 15v-3z" fill="#7fae7a" />
      <path d="M12 5L22 10.5v2L12 18 2 12.5v-2z" fill="#f4efe4" />
      <path d="M12 2.5L22 8v2.5L12 16 2 10.5V8z" fill="#e58fa6" />
      <path d="M12 2.5L22 8l-10 5.5L2 8z" fill="#efaabb" />
    </>
  ),
  koinobori: (
    <>
      <path d="M2 2v20" stroke="#7a6a5c" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M3.5 4q8-1.5 13 .8L22.5 2.5 20.8 7l1.9 4-6.2-2.2Q11 11 3.5 10z" fill="#3a4a58" />
      <path d="M3.5 13.5q7-1.5 11 .6l5.5-2-1.5 4 1.7 3.5-5.7-2Q10 19.5 3.5 18.5z" fill="#c8412c" />
      <path d="M3.5 4l3-.3q1 3 0 6.5l-3-.2zM3.5 13.5l2.7-.3q.8 2.7 0 5.5l-2.7-.2z" fill="#fffaf0" />
      <path d="M3.9 7q1-1.7 2 0M3.9 16.2q.9-1.5 1.8 0" fill="none" stroke="#33302f" strokeWidth="1" strokeLinecap="round" />
      <path d="M5.8 8.7h0M5.6 17.4h0" stroke="#f2b5a7" strokeWidth="1.1" strokeLinecap="round" />
    </>
  ),
  natsumatsuri: (
    <>
      <path d="M12 1v3M12 20v3" stroke="#33302f" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M8.5 5h7q4.5 2.5 4.5 7t-4.5 7h-7Q4 16.5 4 12t4.5-7z" fill="#d8503a" />
      <path d="M5 8.5h14M4.2 12h15.6M5 15.5h14" stroke="#b23a2a" strokeWidth="1.2" />
      <path d="M8 3.2h8v2.3H8zM8 18.5h8v2.3H8z" fill="#33302f" />
    </>
  ),
  hanabi: (
    <g transform="translate(12 12)" strokeLinecap="round">
      <path d={rays(10, 6, 7.5)} stroke="#e0903a" strokeWidth="1.8" />
      <path d={rays(5, 1.5, 3.8, -54)} stroke="#c8412c" strokeWidth="1.8" />
      <path d={dots(ring(10, 10.2))} stroke="#e0903a" strokeWidth="2.4" />
    </g>
  ),
  koyo: <path d={MAPLE} fill="#c2492f" transform="translate(12 12) rotate(18) scale(.8)" />,
  christmas: (
    <>
      <path d="M10.8 18h2.4v4h-2.4z" fill="#6b5445" />
      <path d="M12 3l4.5 6.5h-2l4 5h-2.3L20.5 19h-17l4.3-4.5H5.5l4-5h-2z" fill="#3d7a5f" />
      <path d="M12 .8l.9 1.9 2 .2-1.5 1.4.5 2-1.9-1-1.9 1 .5-2L9.1 2.9l2-.2z" fill="#e3b23c" />
      <path d={dots([[10.5, 10], [13.5, 13], [9, 16.5], [15, 17]])} stroke="#f4d58a" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  flowers: (
    <g transform="translate(12 12.5)">
      {ring(5, 1).map(([x, y], i) => (
        <path key={`${x} ${y}`} d="M0-1Q-5.5-4-3.6-9.5L-1.3-10.8 0-9.2 1.3-10.8 3.6-9.5Q5.5-4 0-1z" fill="#eeb0c2" transform={`rotate(${i * 72})`} />
      ))}
      <path d={rays(5, 0, 4.5)} stroke="#c9607f" strokeWidth="1" strokeLinecap="round" />
      <path d={dots(ring(5, 4.8))} stroke="#c9607f" strokeWidth="1.7" strokeLinecap="round" />
    </g>
  ),
};

export const MARKED_THEMES = Object.keys(MARKS);

export function SeasonMark({ slug }: { slug: string }) {
  if (!MARKS[slug]) return null;
  return (
    <svg className="app__season-mark" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      {MARKS[slug]}
    </svg>
  );
}
