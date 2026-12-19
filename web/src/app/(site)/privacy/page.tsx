import type { Metadata } from "next";
import { gaMeasurementId } from "@/lib/analytics";
import { ExternalTransmission } from "./ExternalTransmission";

export const metadata: Metadata = {
  title: "外部送信について | つくばについて",
  robots: { index: false, follow: true },
};

export default function PrivacyPage() {
  return (
    <main className="app__main">
      <h1 className="app__page-title">外部送信について</h1>
      <ExternalTransmission analytics={Boolean(gaMeasurementId())} />
    </main>
  );
}
