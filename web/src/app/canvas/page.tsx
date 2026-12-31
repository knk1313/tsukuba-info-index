import type { Metadata } from "next";
import { CanvasLoader } from "./CanvasLoader";
import { SITE } from "@/site";

export const metadata: Metadata = {
  title: `部品の一覧 | ${SITE.name}`,
  robots: { index: false, follow: false },
};

export default function CanvasPage() {
  return <CanvasLoader />;
}
