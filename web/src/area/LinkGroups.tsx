import type { ReactNode } from "react";

export interface LinkGroup {
  key: string;
  heading: ReactNode;
  list: ReactNode;
}

export function LinkGroups({ groups }: { groups: readonly LinkGroup[] }) {
  return (
    <div className="app__link-groups">
      {groups.map((group) => (
        <div key={group.key}>
          <h3 className="app__link-heading">{group.heading}</h3>
          {group.list}
        </div>
      ))}
    </div>
  );
}
