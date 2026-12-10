import { ExternalIcon } from "@/components";

export function AdminExternalLink({ href, title, children }: { href: string; title?: string; children: React.ReactNode }) {
  return (
    <a className="admin__external" href={href} title={title} target="_blank" rel="noopener">
      {children}
      <ExternalIcon size={13} />
      <span className="admin__sr">（新しいタブで開きます）</span>
    </a>
  );
}
