import Link from "next/link";

export function EndedNotice({ held, city }: { held: boolean; city: { slug: string; name: string } | null }) {
  return (
    <p className="app__notice">
      {held ? "このイベントは終了しました。" : "このイベントの開催日は過ぎました。"}
      {city ? <Link href={`/areas/${city.slug}/events`}>{`${city.name}のこれからのイベント`}</Link> : <Link href="/events">これからのイベント</Link>}
      から探せます。
    </p>
  );
}
