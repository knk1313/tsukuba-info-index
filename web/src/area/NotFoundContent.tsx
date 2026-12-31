import { ShortcutLinks, type ShortcutLink } from "../components/ShortcutLinks";
import { Link } from "../platform/link";
import { LinkList, type ListedLink } from "./LinkList";

export function NotFoundContent({ shortcuts, links }: { shortcuts: readonly ShortcutLink[]; links: readonly ListedLink[] }) {
  return (
    <main className="app__main">
      <h1 className="app__page-title">ページが見つかりません</h1>
      <p className="app__empty">
        終了したイベントか、URLの間違いかもしれません。<Link href="/">トップへ</Link>
      </p>
      <ShortcutLinks label="これからのイベント" links={shortcuts} />
      <section className="app__section">
        <LinkList links={links} />
      </section>
    </main>
  );
}
