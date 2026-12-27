import { Breadcrumb, type BreadcrumbItem } from "./Breadcrumb";
import { cx } from "./cx";
import { ExternalIcon, MapPinIcon } from "./icons";
import { StatusBadge, type StatusBadgeProps } from "./StatusBadge";
import { isHttpUrl } from "./url";
import "./Button.css";
import "./EntityHeader.css";

export interface EntityHeaderProps {
  title: string;
  breadcrumbs?: readonly BreadcrumbItem[];
  category?: string | null;
  municipality?: string | null;
  status?: Pick<StatusBadgeProps, "label" | "tone"> | null;
  summary?: string | null;
  officialUrl?: string | null;
  reservationUrl?: string | null;
  reservationLabel?: string;
  className?: string;
}

type Outbound = "reserve" | "official";

function ExternalButton({ href, label, variant, outbound }: { href: string; label: string; variant: "primary" | "secondary"; outbound: Outbound }) {
  return (
    <a className={cx("bu-btn", `bu-btn--${variant}`, "bu-btn--md", "bu-entity__button")} href={href} target="_blank" rel="noopener" data-outbound={outbound}>
      <span className="bu-btn__label">{label}</span>
      <ExternalIcon size={16} />
      <span className="bu-entity__sr">（新しいタブで開きます）</span>
    </a>
  );
}

export function EntityHeader({
  title,
  breadcrumbs = [],
  category,
  municipality,
  status,
  summary,
  officialUrl,
  reservationUrl,
  reservationLabel = "申込・予約",
  className,
}: EntityHeaderProps) {
  const reservation = isHttpUrl(reservationUrl) ? reservationUrl : null;
  const official = isHttpUrl(officialUrl) ? officialUrl : null;
  return (
    <header className={cx("bu-entity", className)}>
      {breadcrumbs.length > 0 && <Breadcrumb items={[...breadcrumbs]} />}
      {(category || status) && (
        <div className="bu-entity__eyebrow">
          {category && <span className="bu-entity__category">{category}</span>}
          {status && <StatusBadge label={status.label} tone={status.tone} />}
        </div>
      )}
      <h1 className="bu-entity__title">{title}</h1>
      {municipality && (
        <p className="bu-entity__place">
          <MapPinIcon size={16} />
          {municipality}
        </p>
      )}
      {summary && <p className="bu-entity__summary">{summary}</p>}
      {(reservation || official) && (
        <div className="bu-entity__actions">
          {reservation && <ExternalButton href={reservation} label={reservationLabel} variant="primary" outbound="reserve" />}
          {official && <ExternalButton href={official} label="公式サイト" variant="secondary" outbound="official" />}
        </div>
      )}
    </header>
  );
}
