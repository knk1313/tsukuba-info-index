import { ExternalIcon, isHttpUrl, type EventSummary } from "@/components";
import { cx } from "@/components/cx";

export interface Step {
  href: string;
  label: string;
  outbound: "official" | "reserve";
}

export function placeNextStep(officialUrl: string | null, terms: readonly string[]): Step | null {
  if (!isHttpUrl(officialUrl)) return null;
  const has = (term: string) => terms.includes(term);
  const official = (label: string): Step => ({ href: officialUrl, label, outbound: "official" });
  if (has("利用時間")) return official(`利用時間${has("休み") ? "と休み" : ""}を公式サイトで確認`);
  if (has("休み")) return official("休みを公式サイトで確認");
  if (has("予約")) return official("予約方法を公式サイトで確認");
  return official("公式サイトでくわしく見る");
}

export function openApplicationUrl({ url, ended, status }: { url: string | null; ended: boolean; status: EventSummary["status"] }): string | null {
  return !ended && status === "scheduled" ? url : null;
}

export function eventNextStep({ officialUrl, applicationUrl, ended }: { officialUrl: string | null; applicationUrl: string | null; ended: boolean }): Step | null {
  if (ended) return null;
  if (isHttpUrl(applicationUrl)) return { href: applicationUrl, label: "申込・予約のページへ進む", outbound: "reserve" };
  if (isHttpUrl(officialUrl)) return { href: officialUrl, label: "最新の開催情報を公式サイトで確認", outbound: "official" };
  return null;
}

export function NextStep({ step }: { step: Step | null }) {
  if (!step) return null;
  return (
    <a className={cx("bu-btn", "bu-btn--primary", "bu-btn--lg", "app__next-step")} href={step.href} target="_blank" rel="noopener" data-outbound={step.outbound}>
      <span className="bu-btn__label">{step.label}</span>
      <ExternalIcon size={16} />
      <span className="bu-entity__sr">（新しいタブで開きます）</span>
    </a>
  );
}
