import { cx } from "./cx";
import "./AdminNav.css";

export const ADMIN_NAV_LAYOUTS = ["auto", "vertical", "horizontal"] as const;
export type AdminNavLayout = (typeof ADMIN_NAV_LAYOUTS)[number];

export interface AdminNavItem {
  id: string;
  label: string;
  href: string;
  count?: number;
}

export interface AdminNavProps {
  items: readonly AdminNavItem[];
  current?: string;
  label?: string;
  layout?: AdminNavLayout;
  className?: string;
}

const number = new Intl.NumberFormat("ja-JP");

export function AdminNav({ items, current, label = "管理メニュー", layout = "auto", className }: AdminNavProps) {
  return (
    <nav className={cx("bu-adminnav", `bu-adminnav--${layout}`, className)} aria-label={label}>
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
    </nav>
  );
}
