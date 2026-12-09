export const MENU_PLACEMENTS = ["bottom-start", "bottom-end", "top-start", "top-end"] as const;
export type MenuPlacement = (typeof MENU_PLACEMENTS)[number];

export const MENU_GAP = 6;
export const MENU_EDGE = 8;

export interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export function menuPosition(
  anchor: AnchorRect,
  size: { w: number; h: number },
  placement: MenuPlacement,
  viewport: { w: number; h: number },
): { top: number; left: number } {
  const [side, align] = placement.split("-") as ["top" | "bottom", "start" | "end"];
  const below = anchor.bottom + MENU_GAP;
  const above = anchor.top - MENU_GAP - size.h;
  const fitsBelow = below + size.h <= viewport.h - MENU_EDGE;
  const fitsAbove = above >= MENU_EDGE;
  let top = side === "bottom" ? below : above;
  if (side === "bottom" && !fitsBelow && fitsAbove) top = above;
  if (side === "top" && !fitsAbove && fitsBelow) top = below;
  const preferredLeft = align === "start" ? anchor.left : anchor.right - size.w;
  const left = Math.min(Math.max(preferredLeft, MENU_EDGE), Math.max(MENU_EDGE, viewport.w - size.w - MENU_EDGE));
  return { top: Math.round(top), left: Math.round(left) };
}
