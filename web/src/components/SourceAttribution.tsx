import { cx } from "./cx";
import { formatDate, formatDateTime, parseInstant } from "./format";
import { ExternalIcon } from "./icons";
import { StatusBadge, type StatusBadgeTone } from "./StatusBadge";
import { isHttpUrl } from "./url";
import "./SourceAttribution.css";

export const SOURCE_ATTRIBUTION_VARIANTS = ["full", "inline"] as const;
export type SourceAttributionVariant = (typeof SOURCE_ATTRIBUTION_VARIANTS)[number];

export const FRESHNESS_STATES = ["fresh", "stale", "unknown"] as const;
export type Freshness = (typeof FRESHNESS_STATES)[number];

export const FRESHNESS_BADGES: Record<Freshness, { label: string; tone: StatusBadgeTone }> = {
  fresh: { label: "確認済み", tone: "success" },
  stale: { label: "古い可能性あり", tone: "warning" },
  unknown: { label: "鮮度不明", tone: "neutral" },
};

export interface Source {
  name: string;
  url?: string | null;
  retrievedAt?: string | null;
  license?: string | null;
  licenseUrl?: string | null;
}

export interface SourceAttributionProps {
  sources: readonly Source[];
  checkedAt?: string | null;
  now?: string;
  staleAfterDays?: number;
  variant?: SourceAttributionVariant;
  title?: string;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function getFreshness(checkedAt: string | null | undefined, now: string | undefined, staleAfterDays: number): Freshness {
  const checked = checkedAt ? parseInstant(checkedAt) : null;
  const at = now === undefined ? null : parseInstant(now);
  if (!checked || !at) return "unknown";
  return at.getTime() - checked.getTime() > staleAfterDays * DAY_MS ? "stale" : "fresh";
}

function ExternalLink({ href, outbound, children }: { href: string; outbound?: "source"; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener" data-outbound={outbound}>
      {children}
      <ExternalIcon size={13} />
      <span className="bu-source__sr">（新しいタブで開きます）</span>
    </a>
  );
}

function readable(iso: string | null | undefined): iso is string {
  return Boolean(iso && parseInstant(iso));
}

export function SourceAttribution({
  sources,
  checkedAt,
  now,
  staleAfterDays = 90,
  variant = "full",
  title = "情報の出典",
  headingLevel = 2,
  className,
}: SourceAttributionProps) {
  const freshness = getFreshness(checkedAt, now, staleAfterDays);
  const badge = FRESHNESS_BADGES[freshness];
  const showBadge = freshness !== "unknown";
  const checked = readable(checkedAt) ? checkedAt : null;
  const licenses = [...new Set(sources.map((s) => s.license).filter((l): l is string => Boolean(l)))];

  if (variant === "inline") {
    return (
      <p className={cx("bu-source", "bu-source--inline", className)}>
        {showBadge && <span className={cx("bu-source__fresh", `is-${freshness}`)}>{badge.label}</span>}
        {checked && (
          <span>
            最終確認 <time dateTime={checked}>{formatDate(checked)}</time>
          </span>
        )}
        {sources.length > 0 && (
          <span>
            出典 {sources[0].name}
            {sources.length > 1 && ` ほか${sources.length - 1}件`}
          </span>
        )}
        {licenses.length > 0 && <span className="bu-source__license">{licenses.join("、")}</span>}
      </p>
    );
  }

  const Heading = `h${headingLevel}` as const;
  return (
    <section className={cx("bu-source", "bu-source--full", className)}>
      <Heading className="bu-source__title">{title}</Heading>
      {(showBadge || checked) && (
        <div className="bu-source__status">
          {showBadge && <StatusBadge label={badge.label} tone={badge.tone} />}
          {checked && (
            <span className="bu-source__checked">
              最終確認 <time dateTime={checked}>{formatDateTime(checked)}</time>
            </span>
          )}
        </div>
      )}
      {freshness === "stale" && (
        <p className="bu-source__note">
          最終確認から{staleAfterDays}日以上たっています。最新の情報は公式サイトなどでご確認ください。
        </p>
      )}
      {sources.length === 0 ? (
        <p className="bu-source__empty">出典の記録はありません。</p>
      ) : (
        <ul className="bu-source__list">
          {sources.map((source, i) => (
            <li key={`${i}-${source.name}`} className="bu-source__item">
              <span className="bu-source__name">
                {isHttpUrl(source.url) ? <ExternalLink href={source.url} outbound="source">{source.name}</ExternalLink> : source.name}
              </span>
              {readable(source.retrievedAt) && (
                <span className="bu-source__retrieved">
                  取得 <time dateTime={source.retrievedAt}>{formatDateTime(source.retrievedAt)}</time>
                </span>
              )}
              {source.license && (
                <span className="bu-source__license">
                  {isHttpUrl(source.licenseUrl) ? <ExternalLink href={source.licenseUrl}>{source.license}</ExternalLink> : source.license}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
