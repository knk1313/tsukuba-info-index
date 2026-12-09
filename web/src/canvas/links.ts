import { GROUP_HASH_PREFIX } from "./layout";

export type LinkAction = { kind: "group"; groupId: string } | { kind: "stay" };

export function linkAction(href: string, groupIds: ReadonlySet<string>): LinkAction {
  if (href.startsWith(GROUP_HASH_PREFIX)) {
    const groupId = href.slice(GROUP_HASH_PREFIX.length);
    if (groupIds.has(groupId)) return { kind: "group", groupId };
  }
  return { kind: "stay" };
}

export function formTarget(action: string, entries: Iterable<[string, string]>): string {
  return `${action}?${new URLSearchParams([...entries]).toString()}`;
}
