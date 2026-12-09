import type { Metadata } from "next";
import { CanvasLoader } from "./CanvasLoader";

export const metadata: Metadata = {
  title: "部品の一覧 | つくばについて",
  robots: { index: false, follow: false },
};

export default function CanvasPage() {
  return <CanvasLoader />;
}
