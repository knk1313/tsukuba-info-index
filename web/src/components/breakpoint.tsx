export const BREAKPOINTS = [480, 640, 768, 960, 1024] as const;
export type Breakpoint = (typeof BREAKPOINTS)[number];

export const DEFAULT_BREAKPOINT: Breakpoint = 640;

export function resolveBreakpoint(value: Breakpoint | undefined): Breakpoint {
  return (BREAKPOINTS as readonly unknown[]).includes(value) ? (value as Breakpoint) : DEFAULT_BREAKPOINT;
}

export function breakpointClass(name: string, px: Breakpoint): string {
  return `${name}--bp-${px}`;
}

export function BreakpointStyle({ name, px, rules }: { name: string; px: Breakpoint; rules: (scope: string) => string }) {
  if (px === DEFAULT_BREAKPOINT) return null;
  return (
    <style href={`${name}-bp-${px}`} precedence="default">
      {`@media (max-width:${px}px){${rules(`.${name}.${breakpointClass(name, px)}`)}}`}
    </style>
  );
}
