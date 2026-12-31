import { PageTitle } from "@/area/PageText";
import type { Metadata } from "next";
import { Breadcrumb } from "@/components";
import { gaMeasurementId } from "@/lib/analytics";
import { ExternalTransmission } from "./ExternalTransmission";

export const metadata: Metadata = {
  title: "外部送信について | つくばについて",
  robots: { index: false, follow: true },
};

export default function PrivacyPage() {
  return (
    <main className="app__main app__article">
      <div>
        <Breadcrumb items={[{ label: "ホーム", href: "/" }, { label: "外部送信について" }]} />
        <PageTitle>外部送信について</PageTitle>
      </div>
      <ExternalTransmission analytics={Boolean(gaMeasurementId())} />
    </main>
  );
}
