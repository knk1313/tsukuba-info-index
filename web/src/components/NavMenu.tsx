import { cx } from "./cx";
import { NavDisclosure } from "./NavDisclosure";
import "./NavMenu.css";

export const NAV_MENU_LAYOUTS = ["auto", "inline", "collapsed"] as const;
export type NavMenuLayout = (typeof NAV_MENU_LAYOUTS)[number];

export const NAV_MENU_DEFAULT_BREAKPOINT = 640;

export interface NavMenuItem {
  label: string;
  href: string;
}

export interface NavMenuProps {
  items: readonly NavMenuItem[];
  current?: string;
  label?: string;
  layout?: NavMenuLayout;
  breakpoint?: number;
  className?: string;
}

function normalizeBreakpoint(value: number): number {
  const px = Math.round(value);
  return Number.isFinite(px) && px > 0 ? px : NAV_MENU_DEFAULT_BREAKPOINT;
}

function breakpointCss(px: number): string {
  const scope = `.bu-navmenu--bp-${px}`;
  return `@media (max-width: ${px}px){${scope} .bu-navmenu__inline{display:none}${scope} .bu-navmenu__collapsed{display:block}}`;
}

export function NavMenu({
  items,
  current,
  label = "メニュー",
  layout = "auto",
  breakpoint = NAV_MENU_DEFAULT_BREAKPOINT,
  className,
}: NavMenuProps) {
  const px = layout === "auto" ? normalizeBreakpoint(breakpoint) : undefined;
  const links = items.map((item, i) => (
    <li key={`${i}-${item.href}`}>
      <a className="bu-navmenu__link" href={item.href} aria-current={item.href === current ? "page" : undefined}>
        {item.label}
      </a>
    </li>
  ));

  return (
    <nav className={cx("bu-navmenu", `bu-navmenu--${layout}`, px !== undefined && `bu-navmenu--bp-${px}`, className)} aria-label={label}>
      {px !== undefined && px !== NAV_MENU_DEFAULT_BREAKPOINT && (
        <style href={`bu-navmenu-bp-${px}`} precedence="default">
          {breakpointCss(px)}
        </style>
      )}
      {layout !== "collapsed" && <ul className="bu-navmenu__inline">{links}</ul>}
      {layout !== "inline" && (
        <NavDisclosure className="bu-navmenu__collapsed">
          <ul className="bu-navmenu__list">{links}</ul>
        </NavDisclosure>
      )}
    </nav>
  );
}
