import type { ReactNode } from "react";
import { ExternalIcon } from "../components/icons";
import "./GuideItem.css";

export function GuideItem({ id, title, children }: { id?: string; title: ReactNode; children: ReactNode }) {
  return (
    <article className="app__guide-item" id={id}>
      <h3>{title}</h3>
      {children}
    </article>
  );
}

export function OfficialLink({ to }: { to: { name: string; url: string } }) {
  return (
    <a href={to.url} target="_blank" rel="noopener" data-outbound="official">
      <span className="app__guide-text">
        {to.name.slice(0, -1)}
        <span className="app__guide-end">
          {to.name.slice(-1)}
          <ExternalIcon size={13} />
        </span>
      </span>
      <span className="bu-entity__sr">（新しいタブで開きます）</span>
    </a>
  );
}
