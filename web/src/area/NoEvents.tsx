import { Link } from "../platform/link";

export function NoEvents({ monthHref, listHref }: { monthHref: string | null; listHref: string }) {
  return (
    <p className="app__empty">
      条件に合うイベントはありません。{monthHref ? <Link href={monthHref}>今月のイベント</Link> : <Link href={listHref}>条件をクリア</Link>}
    </p>
  );
}
