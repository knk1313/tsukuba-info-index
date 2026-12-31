export const SECTIONS = { events: "event", facilities: "facility", spots: "spot", workspaces: "workspace" } as const;

export type SectionKind = (typeof SECTIONS)[keyof typeof SECTIONS];

export const KINDS: readonly SectionKind[] = Object.values(SECTIONS);

export const KIND_ADDED_BY_HAND: SectionKind = "workspace";
