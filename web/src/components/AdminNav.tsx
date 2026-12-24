import { BreakpointStyle, breakpointClass, resolveBreakpoint, type Breakpoint } from "./breakpoint";
import { cx } from "./cx";
import { NavDisclosure } from "./NavDisclosure";
import "./AdminNav.css";

export const ADMIN_NAV_LAYOUTS = ["auto", "vertical", "horizontal", "collapsed"] as const;
export type AdminNavLayout = (typeof ADMIN_NAV_LAYOUTS)[number];

export interface AdminNavItem {
  id: string;
  label: string;
  href: string;
  count?: number;
  inTotal?: boolean;
}

export interface AdminNavProps {
  items: readonly AdminNavItem[];
  current?: string;
  label?: string;
  layout?: AdminNavLayout;
  totalLabel?: string;
  breakpoint?: Breakpoint;
  className?: string;
}

const number = new Intl.NumberFormat("ja-JP");

const narrowRules = (s: string) => `${s}>.bu-adminnav__list{display:none}${s} .bu-adminnav__collapsed{display:block}`;

export function AdminNav({
  items,
  current,
  label = "管理メニュー",
  layout = "auto",
  totalLabel = "要対応",
  breakpoint,
  className,
}: AdminNavProps) {
  const px = layout === "auto" ? resolveBreakpoint(breakpoint) : undefined;
  const list = (
    <ul className="bu-adminnav__list">
      {items.map((item) => (
        <li key={item.id}>
          <a className="bu-adminnav__link" href={item.href} aria-current={item.id === current ? "page" : undefined}>
            <span className="bu-adminnav__label">{item.label}</span>
            {item.count !== undefined && item.count > 0 && (
              <span className="bu-adminnav__count">
                <span aria-hidden="true">{number.format(item.count)}</span>
                <span className="bu-adminnav__sr">（{number.format(item.count)}件）</span>
              </span>
            )}
          </a>
        </li>
      ))}
    </ul>
  );
  const total = items.reduce((sum, { count = 0, inTotal = true }) => sum + (inTotal && count > 0 ? count : 0), 0);

  return (
    <nav className={cx("bu-adminnav", `bu-adminnav--${layout}`, px !== undefined && breakpointClass("bu-adminnav", px), className)} aria-label={label}>
      {px !== undefined && <BreakpointStyle name="bu-adminnav" px={px} rules={narrowRules} />}
      {layout !== "collapsed" && list}
      {(layout === "collapsed" || layout === "auto") && (
        <NavDisclosure
          className="bu-adminnav__collapsed"
          align="start"
          toggleLabel={total > 0 ? `メニューを開く（${totalLabel} ${number.format(total)}件）` : "メニューを開く"}
          toggleExtra={
            total > 0 && (
              <span className="bu-adminnav__total" aria-hidden="true">
                {totalLabel}
                <span className="bu-adminnav__count">{number.format(total)}</span>
              </span>
            )
          }
        >
          {list}
        </NavDisclosure>
      )}
    </nav>
  );
}
