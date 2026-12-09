"use client";

import dynamic from "next/dynamic";

const CanvasApp = dynamic(() => import("@/canvas/CanvasApp").then((m) => m.CanvasApp), {
  ssr: false,
});

export function CanvasLoader() {
  return <CanvasApp />;
}
